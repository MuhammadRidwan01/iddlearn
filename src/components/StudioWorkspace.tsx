'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import type { Database, SqlJsStatic } from 'sql.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from 'lucide-react';
import { SCENARIOS, TRACKS } from '@/data/scenarios';
import {
  buildEditorSchemaCompletion,
  TABLES_METADATA,
} from '@/data/schemaMetadata';
import {
  executeWorkspaceQuery,
  getTableRowCounts,
  initWorkspaceDatabase,
  inspectDatabaseViews,
  peekRelationSample,
  resetWorkspaceDatabase,
  type ActiveViewInfo,
} from '@/engine/sqlClient';
import { gradeScenario } from '@/engine/grader';
import { buildExecutionBreakdown } from '@/engine/executionPlan';
import {
  appendHistoryEntry,
  DEFAULT_PROGRESS_STATE,
  formatDurationShort,
  formatTeamProgressSummary,
  getOrCreateDeviceId,
  loadProgressState,
  loadSavedTheme,
  normalizeRoomCode,
  saveDbSnapshotToIdb,
  saveProgressState,
  saveTheme,
  updateExamState,
} from '@/engine/storage';
import type {
  ExamAttemptSummary,
  ExamTimerPreset,
  ExecutionResult,
  ExecutionStage,
  GradeResult,
  QueryResultTable,
  Scenario,
  ScoreboardRoomData,
  StudioMode,
  UserProgressState,
} from '@/types/studio';
import { cn } from '@/lib/format';
import {
  SqlCodeEditor,
  type SqlCodeEditorHandle,
} from '@/components/SqlCodeEditor';
import { SchemaExplorerSidebar } from '@/components/SchemaExplorerSidebar';
import { ResultBottomPane, type BottomTabId } from '@/components/ResultBottomPane';
import { MiniErdModal } from '@/components/MiniErdModal';
import { DataPeekModal } from '@/components/DataPeekModal';
import { ViewDissectorModal } from '@/components/ViewDissectorModal';
import { FormattedText } from '@/components/FormattedText';
import { useConvexStatus } from '@/components/ConvexClientProvider';
import {
  ScoreboardSyncBridge,
  type ScoreboardSyncHandle,
  type SyncStatus,
} from '@/components/ScoreboardSyncBridge';
import { ScoreboardView } from '@/components/ScoreboardView';

interface ExamSession {
  preset: ExamTimerPreset;
  questions: Scenario[];
  currentIndex: number;
  answers: Record<string, string>;
  results: Record<string, { passed: boolean; secondsSpent: number; grade?: GradeResult }>;
  remainingSeconds: number;
  questionStartedAt: number;
  examStartedAt: number;
  finished: boolean;
  summary?: ExamAttemptSummary;
}

const QUICK_SANDBOX_SNIPPETS: { label: string; sql: string }[] = [
  { label: 'SHOW FULL TABLES', sql: 'SHOW FULL TABLES;' },
  { label: 'DESC rental', sql: 'DESCRIBE rental;' },
  {
    label: 'Tagihan belum lunas',
    sql: `SELECT id_rental, nama_pelanggan, mobil, total_tagihan, total_dibayar, sisa_tagihan, status_pembayaran\nFROM v_tagihan_pembayaran_rental\nWHERE status_pembayaran <> 'Lunas'\nORDER BY sisa_tagihan DESC;`,
  },
  {
    label: 'SHOW CREATE VIEW',
    sql: 'SHOW CREATE VIEW v_tagihan_pembayaran_rental;',
  },
];

function pickRandomExamQuestions(all: Scenario[]): Scenario[] {
  return TRACKS.map((t) => {
    const pool = all.filter((s) => s.trackId === t.id);
    const idx = Math.floor(Math.random() * pool.length);
    return pool[idx];
  });
}

export default function StudioWorkspace() {
  const { configured: convexConfigured } = useConvexStatus();
  const sqlRef = useRef<SqlJsStatic | null>(null);
  const dbRef = useRef<Database | null>(null);
  const editorRef = useRef<SqlCodeEditorHandle | null>(null);
  const scoreboardSyncRef = useRef<ScoreboardSyncHandle | null>(null);
  const progressRef = useRef<UserProgressState>(DEFAULT_PROGRESS_STATE);

  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [dbStatusLabel, setDbStatusLabel] = useState<'Memuat WASM' | 'Tersimpan lokal' | 'Baru direset'>('Memuat WASM');

  // Theme & Layout state (4px grid defaults: 48px topbar, 280px sidebar)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const [bottomHeightPct, setBottomHeightPct] = useState(42);
  const [sidebarTab, setSidebarTab] = useState<'scenarios' | 'schema'>('scenarios');
  const [bottomTab, setBottomTab] = useState<BottomTabId>('results');

  // User progress, device identity & realtime scoreboard state
  const [deviceId, setDeviceId] = useState<string>('');
  const [progress, setProgress] = useState<UserProgressState>(DEFAULT_PROGRESS_STATE);
  const [nicknameModalOpen, setNicknameModalOpen] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState('');
  const [roomDraft, setRoomDraft] = useState('');
  const [scoreboardData, setScoreboardData] = useState<ScoreboardRoomData | undefined>(undefined);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [mode, setMode] = useState<StudioMode>('drill');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(SCENARIOS[0].id);
  const [unlockedHintLevel, setUnlockedHintLevel] = useState<0 | 1 | 2 | 3>(0);
  const [drillAutocomplete, setDrillAutocomplete] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Schema metadata state
  const [activeViews, setActiveViews] = useState<ActiveViewInfo[]>([]);
  const [rowCounts, setRowCounts] = useState<Record<string, number>>({});

  // Output state
  const [execution, setExecution] = useState<ExecutionResult | null>(null);
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [stages, setStages] = useState<ExecutionStage[]>([]);

  // Modals state
  const [erdOpen, setErdOpen] = useState(false);
  const [dissectorOpen, setDissectorOpen] = useState(false);
  const [dissectorInitialView, setDissectorInitialView] = useState<string | undefined>(undefined);
  const [peekTarget, setPeekTarget] = useState<{
    name: string;
    totalRows: number;
    sample: QueryResultTable;
    error?: string;
  } | null>(null);

  // Exam state
  const [examPreset, setExamPreset] = useState<ExamTimerPreset>('total-900');
  const [examSession, setExamSession] = useState<ExamSession | null>(null);

  const refreshSchemaMetadata = useCallback((db: Database) => {
    const views = inspectDatabaseViews(db);
    setActiveViews(views);
    const allNames = [
      ...TABLES_METADATA.map((t) => t.name),
      ...views.map((v) => v.name),
    ];
    setRowCounts(getTableRowCounts(db, allNames));
  }, []);

  useEffect(() => {
    const savedTheme = loadSavedTheme();
    setTheme(savedTheme);
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');

    const localDeviceId = getOrCreateDeviceId();
    setDeviceId(localDeviceId);

    const loadedProgress = loadProgressState();
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const viewParam = params.get('view');

    const resolvedRoom = roomParam
      ? normalizeRoomCode(roomParam)
      : normalizeRoomCode(loadedProgress.roomCode);

    const initialProgress: UserProgressState = {
      ...loadedProgress,
      roomCode: resolvedRoom,
    };
    if (roomParam && resolvedRoom !== loadedProgress.roomCode) {
      saveProgressState(initialProgress);
    }

    progressRef.current = initialProgress;
    setProgress(initialProgress);
    setNicknameDraft(initialProgress.nickname);
    setRoomDraft(resolvedRoom === 'global' ? '' : resolvedRoom);
    if (viewParam === 'scoreboard') {
      setMode('scoreboard');
    }
    if (!initialProgress.nickname.trim()) {
      setNicknameModalOpen(true);
    }

    let cancelled = false;
    initWorkspaceDatabase()
      .then(({ SQL, db }) => {
        if (cancelled) {
          db.close();
          return;
        }
        sqlRef.current = SQL;
        dbRef.current = db;
        refreshSchemaMetadata(db);
        setDbStatusLabel('Tersimpan lokal');
        setEngineReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          setEngineError(err instanceof Error ? err.message : String(err));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [refreshSchemaMetadata]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    saveTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  const updateProgress = useCallback(
    (updater: (prev: UserProgressState) => UserProgressState) => {
      setProgress((prev) => {
        const next = updater(prev);
        progressRef.current = next;
        saveProgressState(next);
        return next;
      });
    },
    []
  );

  const handleChangeRoom = useCallback(
    (rawRoom: string) => {
      const normalized = normalizeRoomCode(rawRoom);
      updateProgress((prev) => ({ ...prev, roomCode: normalized }));
      setRoomDraft(normalized === 'global' ? '' : normalized);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (normalized === 'global') {
          url.searchParams.delete('room');
        } else {
          url.searchParams.set('room', normalized);
        }
        window.history.replaceState({}, '', url.toString());
      }
    },
    [updateProgress]
  );

  const handleSyncStatusChange = useCallback(
    (status: SyncStatus, errorMessage?: string | null) => {
      setSyncStatus(status);
      setSyncError(errorMessage ?? null);
    },
    []
  );

  const handleMergedCompletedIds = useCallback(
    (mergedIds: string[]) => {
      updateProgress((prev) => {
        const nextSet = new Set([...prev.completedScenarioIds, ...mergedIds]);
        if (nextSet.size === prev.completedScenarioIds.length) {
          return prev;
        }
        return {
          ...prev,
          completedScenarioIds: Array.from(nextSet),
        };
      });
    },
    [updateProgress]
  );

  const activeScenario: Scenario = useMemo(() => {
    if (mode === 'exam' && examSession && !examSession.finished) {
      return examSession.questions[examSession.currentIndex];
    }
    return SCENARIOS.find((s) => s.id === selectedScenarioId) ?? SCENARIOS[0];
  }, [mode, examSession, selectedScenarioId]);

  const activeScenarioIndex = useMemo(
    () => SCENARIOS.findIndex((s) => s.id === activeScenario.id),
    [activeScenario.id]
  );

  const currentSql = useMemo(() => {
    if (mode === 'sandbox') {
      return progress.sandboxSql;
    }
    if (mode === 'exam' && examSession && !examSession.finished) {
      const q = examSession.questions[examSession.currentIndex];
      return examSession.answers[q.id] ?? '';
    }
    return (
      progress.savedQueriesByScenario[activeScenario.id] ??
      activeScenario.starterSql ??
      ''
    );
  }, [mode, progress.sandboxSql, progress.savedQueriesByScenario, examSession, activeScenario]);

  const handleEditorChange = useCallback(
    (val: string) => {
      if (mode === 'sandbox') {
        updateProgress((prev) => ({ ...prev, sandboxSql: val }));
        return;
      }
      if (mode === 'exam' && examSession && !examSession.finished) {
        const q = examSession.questions[examSession.currentIndex];
        setExamSession((prev) =>
          prev
            ? {
                ...prev,
                answers: { ...prev.answers, [q.id]: val },
              }
            : null
        );
        return;
      }
      updateProgress((prev) => ({
        ...prev,
        savedQueriesByScenario: {
          ...prev.savedQueriesByScenario,
          [activeScenario.id]: val,
        },
      }));
    },
    [mode, examSession, activeScenario.id, updateProgress]
  );

  const schemaCompletion = useMemo(
    () =>
      buildEditorSchemaCompletion(
        activeViews.map((v) => ({ name: v.name, columns: v.columns }))
      ),
    [activeViews]
  );

  const effectiveAutocomplete = mode === 'exam' ? false : drillAutocomplete;

  const handleRunQuery = useCallback(async () => {
    const db = dbRef.current;
    if (!db) return;

    const res = executeWorkspaceQuery(db, currentSql);
    setExecution(res);
    setBottomTab('results');

    const lastTbl = res.tables.length > 0 ? res.tables[res.tables.length - 1] : null;
    if (res.ok && lastTbl) {
      setStages(
        buildExecutionBreakdown(
          db,
          currentSql,
          lastTbl.values.length,
          lastTbl.columns.length
        )
      );
    } else if (res.ok && res.createsOrDropsView) {
      setStages(buildExecutionBreakdown(db, currentSql, 0, 0));
    } else {
      setStages([]);
    }

    if (res.ok) {
      await saveDbSnapshotToIdb(db.export());
      setDbStatusLabel('Tersimpan lokal');
      refreshSchemaMetadata(db);
    }

    updateProgress((prev) => ({
      ...prev,
      history: appendHistoryEntry(prev.history, {
        sql: currentSql,
        mode,
        rowCount: lastTbl ? lastTbl.values.length : null,
        ok: res.ok,
        durationMs: res.executionTimeMs,
      }),
    }));
  }, [currentSql, mode, refreshSchemaMetadata, updateProgress]);

  const handleResetDb = useCallback(async () => {
    const SQL = sqlRef.current;
    if (!SQL) return;
    const fresh = await resetWorkspaceDatabase(SQL, dbRef.current);
    dbRef.current = fresh;
    refreshSchemaMetadata(fresh);
    setDbStatusLabel('Baru direset');
    setExecution(null);
    setStages([]);
    setTimeout(() => setDbStatusLabel('Tersimpan lokal'), 2200);
  }, [refreshSchemaMetadata]);

  const handleSubmitGrade = useCallback(async () => {
    const SQL = sqlRef.current;
    const db = dbRef.current;
    if (!SQL || !db || mode === 'sandbox') return;

    const execRes = executeWorkspaceQuery(db, currentSql);
    setExecution(execRes);

    const lastTbl =
      execRes.tables.length > 0 ? execRes.tables[execRes.tables.length - 1] : null;
    if (execRes.ok) {
      setStages(
        buildExecutionBreakdown(
          db,
          currentSql,
          lastTbl ? lastTbl.values.length : 0,
          lastTbl ? lastTbl.columns.length : 0
        )
      );
      await saveDbSnapshotToIdb(db.export());
      refreshSchemaMetadata(db);
    }

    const gradeRes = gradeScenario(SQL, activeScenario, currentSql);
    setGrade(gradeRes);
    setBottomTab('grading');

    if (gradeRes.passed) {
      updateProgress((prev) => {
        const exists = prev.completedScenarioIds.includes(activeScenario.id);
        return exists
          ? prev
          : {
              ...prev,
              completedScenarioIds: [...prev.completedScenarioIds, activeScenario.id],
            };
      });
    }

    if (mode === 'exam' && examSession && !examSession.finished) {
      const now = Date.now();
      const spent = Math.max(
        1,
        Math.round((now - examSession.questionStartedAt) / 1000)
      );
      const q = examSession.questions[examSession.currentIndex];

      setExamSession((prev) => {
        if (!prev) return null;
        const prevSpent = prev.results[q.id]?.secondsSpent ?? 0;
        const updatedResults = {
          ...prev.results,
          [q.id]: {
            passed: gradeRes.passed,
            secondsSpent: prevSpent + spent,
            grade: gradeRes,
          },
        };

        const isLast = prev.currentIndex >= prev.questions.length - 1;
        if (gradeRes.passed && !isLast) {
          return {
            ...prev,
            results: updatedResults,
            currentIndex: prev.currentIndex + 1,
            remainingSeconds:
              prev.preset === 'per-question-180' ? 180 : prev.remainingSeconds,
            questionStartedAt: now,
          };
        }

        return {
          ...prev,
          results: updatedResults,
          questionStartedAt: now,
        };
      });
    }
  }, [
    mode,
    currentSql,
    activeScenario,
    examSession,
    refreshSchemaMetadata,
    updateProgress,
  ]);

  const finalizeExam = useCallback(
    (session: ExamSession) => {
      if (session.finished) return;
      const SQL = sqlRef.current;
      const now = Date.now();
      const totalSeconds = Math.max(
        1,
        Math.round((now - session.examStartedAt) / 1000)
      );

      const newlyPassedIds: string[] = [];
      const perQuestion = session.questions.map((q) => {
        const existing = session.results[q.id];
        if (existing) {
          if (existing.passed) newlyPassedIds.push(q.id);
          return {
            scenarioId: q.id,
            title: q.title,
            passed: existing.passed,
            secondsSpent: existing.secondsSpent,
          };
        }
        const rawAns = session.answers[q.id] ?? '';
        const autoGrade =
          SQL && rawAns.trim() ? gradeScenario(SQL, q, rawAns) : undefined;
        if (autoGrade?.passed) {
          newlyPassedIds.push(q.id);
        }
        return {
          scenarioId: q.id,
          title: q.title,
          passed: !!autoGrade?.passed,
          secondsSpent: 0,
        };
      });

      const score = perQuestion.filter((p) => p.passed).length;
      const summary: ExamAttemptSummary = {
        score,
        total: session.questions.length,
        durationSeconds: totalSeconds,
        completedAt: new Date().toISOString(),
        preset: session.preset,
        perQuestion,
      };

      const mergedCompletedIds = Array.from(
        new Set([...progressRef.current.completedScenarioIds, ...newlyPassedIds])
      );

      updateProgress((prev) => {
        const withCompleted: UserProgressState = {
          ...prev,
          completedScenarioIds: Array.from(
            new Set([...prev.completedScenarioIds, ...newlyPassedIds])
          ),
        };
        return updateExamState(withCompleted, summary);
      });

      setExamSession({
        ...session,
        finished: true,
        summary,
      });

      if (scoreboardSyncRef.current) {
        void scoreboardSyncRef.current.recordExam({
          preset: session.preset,
          score,
          total: session.questions.length,
          durationSeconds: totalSeconds,
          passedScenarioIds: newlyPassedIds,
          completedScenarioIds: mergedCompletedIds,
        });
      }
    },
    [updateProgress]
  );

  useEffect(() => {
    if (mode !== 'exam' || !examSession || examSession.finished) return;

    const interval = window.setInterval(() => {
      setExamSession((prev) => {
        if (!prev || prev.finished) return prev;
        if (prev.remainingSeconds <= 1) {
          if (prev.preset === 'per-question-180') {
            const SQL = sqlRef.current;
            const q = prev.questions[prev.currentIndex];
            const ans = prev.answers[q.id] ?? '';
            const g = SQL && ans.trim() ? gradeScenario(SQL, q, ans) : undefined;
            const spent = Math.max(
              1,
              Math.round((Date.now() - prev.questionStartedAt) / 1000)
            );
            const nextResults = {
              ...prev.results,
              [q.id]: {
                passed: !!g?.passed,
                secondsSpent: (prev.results[q.id]?.secondsSpent ?? 0) + spent,
                grade: g,
              },
            };

            if (prev.currentIndex < prev.questions.length - 1) {
              return {
                ...prev,
                results: nextResults,
                currentIndex: prev.currentIndex + 1,
                remainingSeconds: 180,
                questionStartedAt: Date.now(),
              };
            }
            setTimeout(() => finalizeExam({ ...prev, results: nextResults }), 0);
            return { ...prev, remainingSeconds: 0 };
          } else {
            setTimeout(() => finalizeExam(prev), 0);
            return { ...prev, remainingSeconds: 0 };
          }
        }
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [mode, examSession, finalizeExam]);

  const startNewExam = () => {
    const questions = pickRandomExamQuestions(SCENARIOS);
    const initialSecs =
      examPreset === 'per-question-180'
        ? 180
        : examPreset === 'total-600'
        ? 600
        : 900;

    setExecution(null);
    setGrade(null);
    setStages([]);
    setExamSession({
      preset: examPreset,
      questions,
      currentIndex: 0,
      answers: {},
      results: {},
      remainingSeconds: initialSecs,
      questionStartedAt: Date.now(),
      examStartedAt: Date.now(),
      finished: false,
    });
  };

  const handleSelectScenario = (sc: Scenario) => {
    setSelectedScenarioId(sc.id);
    setMode('drill');
    setUnlockedHintLevel(0);
    setExecution(null);
    setGrade(null);
    setStages([]);
  };

  const handlePeekRelation = (relationName: string) => {
    const db = dbRef.current;
    if (!db) return;
    const peek = peekRelationSample(db, relationName, 5);
    setPeekTarget({
      name: relationName,
      totalRows: peek.totalRows,
      sample: peek.sample,
      error: peek.error,
    });
  };

  const handleCopyProgress = async () => {
    const text = formatTeamProgressSummary(progress, TRACKS, SCENARIOS);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    }
  };

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;

    const onMove = (ev: MouseEvent) => {
      const next = Math.min(420, Math.max(240, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const startVerticalResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = rightPaneRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMove = (ev: MouseEvent) => {
      const offsetFromBottom = rect.bottom - ev.clientY;
      const pct = (offsetFromBottom / rect.height) * 100;
      setBottomHeightPct(Math.min(72, Math.max(24, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const completedIdsSet = useMemo(
    () => new Set(progress.completedScenarioIds),
    [progress.completedScenarioIds]
  );

  const isExamOverview = mode === 'exam' && (!examSession || examSession.finished);
  const isScoreboardMode = mode === 'scoreboard';
  const showSidebar = sidebarOpen && !isExamOverview && !isScoreboardMode;

  if (engineError) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface p-6">
        <div className="max-w-md rounded-xl border border-line bg-surface-subtle p-6 text-center space-y-3">
          <p className="text-sm font-medium text-negative">
            Gagal memuat mesin SQLite WASM
          </p>
          <p className="font-mono text-xs text-ink-secondary">{engineError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-press h-9 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
          >
            Muat ulang halaman
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-surface text-ink">
      {convexConfigured && deviceId && (
        <ScoreboardSyncBridge
          ref={scoreboardSyncRef}
          deviceId={deviceId}
          nickname={progress.nickname}
          roomCode={normalizeRoomCode(progress.roomCode)}
          completedScenarioIds={progress.completedScenarioIds}
          bestExam={progress.bestExam}
          lastExam={progress.lastExam}
          onBoardChange={setScoreboardData}
          onSyncStatusChange={handleSyncStatusChange}
          onMergedCompletedIds={handleMergedCompletedIds}
        />
      )}

      {/* =====================================================================
          TOP BAR (48px / 4px grid, quiet chrome)
      ===================================================================== */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-subtle px-4">
        {/* Left: Sidebar Toggle + Wordmark + Profile */}
        <div className="flex min-w-0 items-center gap-2">
          {!isExamOverview && !isScoreboardMode && (
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? 'Sembunyikan panel kiri' : 'Tampilkan panel kiri'}
              className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-elevated hover:text-ink"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4 stroke-[1.5]" />
              ) : (
                <PanelLeftOpen className="h-4 w-4 stroke-[1.5]" />
              )}
            </button>
          )}

          <div className="flex min-w-0 items-baseline gap-2">
            <span className="truncate text-sm font-semibold text-ink">
              SQL Studio
            </span>
            <span className="hidden sm:inline font-mono text-xs text-ink-muted">
              rental_mobil
            </span>
          </div>

          <div className="hidden md:block mx-1 h-4 w-px bg-line" />

          <button
            type="button"
            onClick={() => {
              setNicknameDraft(progress.nickname);
              setRoomDraft(progress.roomCode === 'global' ? '' : progress.roomCode);
              setNicknameModalOpen(true);
            }}
            title="Ubah nama panggilan dan kode ruang"
            className="btn-press hidden md:inline-flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-ink-secondary hover:bg-surface-elevated hover:text-ink"
          >
            <span className="max-w-[120px] truncate font-medium text-ink">
              {progress.nickname.trim() || 'Isi nama'}
            </span>
            {progress.roomCode && progress.roomCode !== 'global' && (
              <span className="hidden lg:inline font-mono text-[11px] text-accent-ink">
                #{progress.roomCode}
              </span>
            )}
            <span className="font-mono text-xs tabular-nums text-ink-muted">
              {completedIdsSet.size}/{SCENARIOS.length}
            </span>
          </button>
        </div>

        {/* Center: 4 Mode Switcher */}
        <nav
          aria-label="Mode kerja studio"
          className="flex items-center gap-1 rounded-lg border border-line bg-surface-sunken p-1"
        >
          {(
            [
              { id: 'drill', label: 'Drill' },
              { id: 'exam', label: 'Exam' },
              { id: 'sandbox', label: 'Sandbox' },
              { id: 'scoreboard', label: 'Scoreboard' },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            const liveCount =
              item.id === 'scoreboard' && scoreboardData
                ? scoreboardData.summary.participantCount
                : null;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={cn(
                  'btn-press inline-flex h-7 items-center gap-2 rounded px-3 text-xs font-medium',
                  active
                    ? 'bg-surface-elevated text-ink ring-1 ring-line'
                    : 'text-ink-muted hover:text-ink'
                )}
              >
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                )}
                <span>{item.label}</span>
                {liveCount !== null && liveCount > 0 && (
                  <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-ink-muted">
                    {liveCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Quiet Telemetry + Secondary Controls + Theme */}
        <div className="flex items-center gap-1">
          <div className="hidden xl:flex items-center gap-2 px-2 text-xs text-ink-muted">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                engineReady ? 'bg-positive' : 'bg-ink-muted'
              )}
            />
            <span>{dbStatusLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => setErdOpen(true)}
            className="btn-press hidden sm:inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-ink-secondary hover:bg-surface-elevated hover:text-ink"
          >
            Diagram ERD
          </button>

          <button
            type="button"
            disabled={!engineReady}
            onClick={handleResetDb}
            title="Kembalikan tabel dan view ke kondisi awal seed.sql"
            className="btn-press hidden sm:inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-ink-secondary hover:bg-surface-elevated hover:text-ink disabled:opacity-50"
          >
            Reset DB
          </button>

          <button
            type="button"
            onClick={handleCopyProgress}
            title="Salin ringkasan progres tim"
            className={cn(
              'btn-press inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium',
              copiedSummary
                ? 'text-positive'
                : 'text-ink-secondary hover:bg-surface-elevated hover:text-ink'
            )}
          >
            {copiedSummary && <Check className="h-4 w-4 stroke-[1.5]" />}
            <span>{copiedSummary ? 'Tersalin' : 'Salin progres'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ganti tema terang atau gelap"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-elevated hover:text-ink"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 stroke-[1.5]" />
            ) : (
              <Moon className="h-4 w-4 stroke-[1.5]" />
            )}
          </button>
        </div>
      </header>

      {/* =====================================================================
          MAIN SPLIT WORKSPACE
      ===================================================================== */}
      <div className="flex flex-1 overflow-hidden">
        {/* LEFT SIDEBAR */}
        {showSidebar && (
          <>
            <aside
              style={{ width: sidebarWidth }}
              className="h-full shrink-0 overflow-hidden border-r border-line"
            >
              <SchemaExplorerSidebar
                activeTab={sidebarTab}
                onTabChange={setSidebarTab}
                tracks={TRACKS}
                scenarios={SCENARIOS}
                completedIds={completedIdsSet}
                selectedScenarioId={activeScenario.id}
                onSelectScenario={handleSelectScenario}
                mode={mode}
                activeViews={activeViews}
                rowCounts={rowCounts}
                onInsertSnippet={(snippet) =>
                  editorRef.current?.insertSnippetAtCursor(snippet)
                }
                onPeekRelation={handlePeekRelation}
                onOpenViewDissector={(vName) => {
                  setDissectorInitialView(vName);
                  setDissectorOpen(true);
                }}
              />
            </aside>
            <div
              onMouseDown={startSidebarResize}
              title="Geser untuk mengubah lebar panel kiri"
              className="w-1 shrink-0 cursor-col-resize bg-transparent transition-colors duration-150 ease-calm hover:bg-accent/50"
            />
          </>
        )}

        {/* RIGHT MAIN PANE */}
        <main
          ref={rightPaneRef}
          className="flex flex-1 flex-col overflow-hidden bg-surface"
        >
          {/* LIVE SCOREBOARD FULL VIEW */}
          {isScoreboardMode ? (
            <ScoreboardView
              convexConfigured={convexConfigured}
              syncStatus={syncStatus}
              syncError={syncError}
              board={scoreboardData}
              progress={progress}
              onChangeRoom={handleChangeRoom}
              onOpenProfileModal={() => {
                setNicknameDraft(progress.nickname);
                setRoomDraft(progress.roomCode === 'global' ? '' : progress.roomCode);
                setNicknameModalOpen(true);
              }}
              onStartExamMode={() => setMode('exam')}
              onBackToDrill={() => setMode('drill')}
              onManualSync={() => {
                void scoreboardSyncRef.current?.forceSync();
              }}
            />
          ) : isExamOverview ? (
            <div className="flex flex-1 overflow-y-auto px-6 py-8">
              <div className="mx-auto my-auto w-full max-w-5xl">
                {!examSession ? (
                  <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                    {/* Left Brief Column */}
                    <div className="space-y-6 lg:col-span-5">
                      <div className="space-y-3">
                        <p className="font-mono text-xs text-accent-ink">
                          rental_mobil · 5 soal lintas track
                        </p>
                        <h1 className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink">
                          Simulasi live-scripting ujian basis data
                        </h1>
                        <p className="text-sm leading-6 text-ink-secondary">
                          Lima skenario dipilih acak mewakili pembacaan data, relasi JOIN, agregasi, DML, dan pembuatan{' '}
                          <code className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-xs text-ink">
                            VIEW
                          </code>
                          . Selama ujian berjalan, petunjuk dan pelengkap otomatis dimatikan agar menyerupai pengujian langsung di kelas.
                        </p>
                      </div>

                      <div className="divide-y divide-line rounded-xl border border-line bg-surface-subtle">
                        {TRACKS.map((t, idx) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between gap-4 px-4 py-2 text-xs"
                          >
                            <span className="shrink-0 whitespace-nowrap font-mono tabular-nums text-ink-muted">
                              0{idx + 1} · {t.shortLabel}
                            </span>
                            <span className="truncate text-right text-ink-secondary">
                              {t.focus.split(',').slice(0, 3).join(', ')}
                            </span>
                          </div>
                        ))}
                      </div>

                      {progress.bestExam && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-xs">
                          <span className="text-ink-secondary">
                            Rekor terbaik:{' '}
                            <span className="font-mono font-medium tabular-nums text-ink">
                              {progress.bestExam.score}/{progress.bestExam.total}
                            </span>{' '}
                            ({formatDurationShort(progress.bestExam.durationSeconds)})
                          </span>
                          {progress.lastExam && (
                            <span className="font-mono tabular-nums text-ink-muted">
                              Terakhir {progress.lastExam.score}/{progress.lastExam.total} ·{' '}
                              {formatDurationShort(progress.lastExam.durationSeconds)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Right Preset & Launch Column */}
                    <div className="rounded-2xl border border-line bg-surface-subtle p-6 space-y-6 lg:col-span-7">
                      <div className="space-y-1">
                        <h2 className="text-base font-medium text-ink">
                          Pilih batas waktu pengerjaan
                        </h2>
                        <p className="text-xs text-ink-muted">
                          Jawaban dievaluasi otomatis terhadap hasil kueri referensi pada snapshot database bersih
                        </p>
                      </div>

                      <div className="space-y-3">
                        {(
                          [
                            {
                              id: 'per-question-180',
                              title: '3 menit per soal',
                              meta: '5 × 03:00',
                              desc: 'Waktu dihitung terpisah untuk tiap soal dan berpindah otomatis saat habis',
                            },
                            {
                              id: 'total-900',
                              title: '15 menit total',
                              meta: '15:00',
                              desc: 'Alokasi waktu gabungan yang bebas dibagi sendiri di antara kelima soal',
                            },
                            {
                              id: 'total-600',
                              title: '10 menit sprint',
                              meta: '10:00',
                              desc: 'Latihan ketepatan kueri berkecepatan tinggi menjelang jadwal ujian',
                            },
                          ] as const
                        ).map((opt) => {
                          const selected = examPreset === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setExamPreset(opt.id)}
                              className={cn(
                                'w-full rounded-xl border p-4 text-left transition-colors duration-150 ease-calm',
                                selected
                                  ? 'border-accent bg-surface-elevated'
                                  : 'border-line bg-surface hover:border-line-strong'
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-medium text-ink">
                                  {opt.title}
                                </span>
                                <span
                                  className={cn(
                                    'font-mono text-xs tabular-nums',
                                    selected ? 'text-accent-ink font-medium' : 'text-ink-muted'
                                  )}
                                >
                                  {opt.meta}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-5 text-ink-secondary">
                                {opt.desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setMode('drill')}
                          className="btn-press h-10 rounded-lg border border-line bg-surface px-4 text-xs font-medium text-ink-secondary hover:text-ink"
                        >
                          Kembali ke Drill
                        </button>
                        <button
                          type="button"
                          disabled={!engineReady}
                          onClick={startNewExam}
                          className="btn-press h-10 rounded-lg bg-ink px-5 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90 disabled:opacity-50"
                        >
                          Mulai ujian
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  /* POST-EXAM SCORECARD */
                  <div className="rounded-2xl border border-line bg-surface-subtle p-6 space-y-6">
                    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
                      <div className="space-y-1">
                        <p className="font-mono text-xs text-ink-muted">
                          Ringkasan simulasi ujian
                        </p>
                        <div className="flex items-baseline gap-3">
                          <span className="font-mono text-[32px] font-medium leading-none tabular-nums text-ink">
                            {examSession.summary?.score}/{examSession.summary?.total}
                          </span>
                          <span className="text-sm text-ink-secondary">
                            soal terjawab tepat dalam{' '}
                            <span className="font-mono tabular-nums text-ink">
                              {formatDurationShort(examSession.summary?.durationSeconds ?? 0)}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setMode('scoreboard')}
                          className="btn-press h-9 rounded-lg border border-accent/50 bg-accent-soft px-4 text-xs font-medium text-accent-ink hover:border-accent"
                        >
                          Lihat Scoreboard →
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyProgress}
                          className="btn-press h-9 rounded-lg border border-line-strong bg-surface px-4 text-xs font-medium text-ink hover:bg-surface-elevated"
                        >
                          {copiedSummary ? 'Skor tersalin' : 'Salin skor tim'}
                        </button>
                        <button
                          type="button"
                          onClick={startNewExam}
                          className="btn-press h-9 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                        >
                          Paket soal baru
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-line bg-surface">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
                            <th className="px-4 py-2 font-normal">Skenario</th>
                            <th className="px-4 py-2 font-normal">Status</th>
                            <th className="px-4 py-2 text-right font-normal">Durasi</th>
                            <th className="px-4 py-2 text-right font-normal">Tinjau</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {examSession.summary?.perQuestion.map((item) => {
                            const fullSc = SCENARIOS.find(
                              (s) => s.id === item.scenarioId
                            );
                            return (
                              <tr key={item.scenarioId} className="hover:bg-surface-subtle/50">
                                <td className="px-4 py-3">
                                  <span className="mr-2 font-mono text-xs tabular-nums text-ink-muted">
                                    {item.scenarioId}
                                  </span>
                                  <span className="font-medium text-ink">
                                    {item.title}
                                  </span>
                                </td>
                                <td className="px-4 py-3">
                                  <span
                                    className={cn(
                                      'font-mono text-xs font-medium',
                                      item.passed ? 'text-positive' : 'text-negative'
                                    )}
                                  >
                                    {item.passed ? 'Lulus' : 'Belum tepat'}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                                  {item.secondsSpent > 0 ? `${item.secondsSpent}s` : '—'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {fullSc && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const examAns =
                                          examSession.answers[item.scenarioId];
                                        if (examAns) {
                                          updateProgress((prev) => ({
                                            ...prev,
                                            savedQueriesByScenario: {
                                              ...prev.savedQueriesByScenario,
                                              [item.scenarioId]: examAns,
                                            },
                                          }));
                                        }
                                        handleSelectScenario(fullSc);
                                      }}
                                      className="font-medium text-ink hover:text-accent-ink"
                                    >
                                      Buka di Drill →
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ===============================================================
               ACTIVE STUDIO UPPER + LOWER SPLIT (DRILL / ACTIVE EXAM / SANDBOX)
            =============================================================== */
            <>
              {/* TOP RIGHT: PROMPT + CODEMIRROR EDITOR */}
              <div
                style={{ height: `${100 - bottomHeightPct}%` }}
                className="flex flex-col overflow-hidden"
              >
                {/* DRILL HEADER + NON-CLIPPING BRIEF */}
                {mode === 'drill' && (
                  <>
                    {/* Pinned 40px Scenario Title & Controls Bar */}
                    <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-subtle px-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 font-mono text-xs tabular-nums text-ink-muted">
                          {activeScenario.id}
                        </span>
                        <h2 className="truncate text-[13px] font-medium text-ink">
                          {activeScenario.title}
                        </h2>
                        {completedIdsSet.has(activeScenario.id) && (
                          <span className="shrink-0 font-mono text-xs font-medium text-positive">
                            Selesai
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {/* Progressive 3-Tier Hints */}
                        <div className="flex items-center gap-1 rounded-lg bg-surface-sunken p-0.5">
                          {([1, 2, 3] as const).map((lvl) => {
                            const isCurrent = unlockedHintLevel === lvl;
                            return (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() =>
                                  setUnlockedHintLevel((prev) =>
                                    prev === lvl ? 0 : lvl
                                  )
                                }
                                className={cn(
                                  'btn-press h-6 rounded px-2 text-xs font-medium',
                                  isCurrent
                                    ? 'bg-surface-elevated text-accent-ink ring-1 ring-accent/40'
                                    : 'text-ink-muted hover:text-ink'
                                )}
                              >
                                {lvl === 1 ? 'Petunjuk 1' : lvl}
                              </button>
                            );
                          })}
                        </div>

                        {activeScenario.trackId === 'track-5' && (
                          <button
                            type="button"
                            onClick={() => setDissectorOpen(true)}
                            className="btn-press hidden sm:inline-flex h-7 items-center rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
                          >
                            Bedah 6 view
                          </button>
                        )}

                        {/* Prev / Next */}
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={activeScenarioIndex <= 0}
                            onClick={() =>
                              handleSelectScenario(SCENARIOS[activeScenarioIndex - 1])
                            }
                            title="Soal sebelumnya"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary hover:text-ink disabled:opacity-40"
                          >
                            <ChevronLeft className="h-4 w-4 stroke-[1.5]" />
                          </button>
                          <span className="px-1 font-mono text-xs tabular-nums text-ink-muted">
                            {activeScenarioIndex + 1}/{SCENARIOS.length}
                          </span>
                          <button
                            type="button"
                            disabled={activeScenarioIndex >= SCENARIOS.length - 1}
                            onClick={() =>
                              handleSelectScenario(SCENARIOS[activeScenarioIndex + 1])
                            }
                            title="Soal berikutnya"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface text-ink-secondary hover:text-ink disabled:opacity-40"
                          >
                            <ChevronRight className="h-4 w-4 stroke-[1.5]" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Scrollable Problem Brief + Hints (Title stays pinned above) */}
                    <div className="max-h-[42%] shrink-0 overflow-y-auto border-b border-line bg-surface-subtle/40 px-4 py-3 space-y-2">
                      <FormattedText
                        text={activeScenario.lecturerPrompt}
                        className="max-w-[84ch] text-[13px] leading-5 text-ink-secondary"
                      />

                      <div className="font-mono text-xs text-ink-muted">
                        {activeScenario.concepts.join(' · ')}
                      </div>

                      {unlockedHintLevel > 0 && (
                        <div className="mt-2 rounded-lg border border-line border-l-2 border-l-accent bg-surface p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-medium text-accent-ink">
                              Petunjuk {unlockedHintLevel}
                            </span>
                            {unlockedHintLevel === 3 && (
                              <button
                                type="button"
                                onClick={() => handleEditorChange(activeScenario.referenceQuery)}
                                className="btn-press h-7 rounded border border-line-strong bg-surface-subtle px-2.5 text-xs font-medium text-ink hover:bg-surface-elevated"
                              >
                                Tempel ke editor
                              </button>
                            )}
                          </div>
                          {unlockedHintLevel === 3 ? (
                            <pre className="whitespace-pre-wrap break-words rounded bg-surface-sunken p-3 font-mono text-xs leading-5 text-ink">
                              {activeScenario.referenceQuery}
                            </pre>
                          ) : (
                            <FormattedText
                              text={activeScenario.hints[unlockedHintLevel - 1] ?? ''}
                              className="leading-5 text-ink-secondary"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* ACTIVE EXAM QUESTION BAR */}
                {mode === 'exam' && examSession && !examSession.finished && (
                  <>
                    <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface-subtle px-4">
                      <div className="flex min-w-0 items-center gap-1">
                        {examSession.questions.map((q, idx) => {
                          const qRes = examSession.results[q.id];
                          const isCur = idx === examSession.currentIndex;
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                setExecution(null);
                                setGrade(qRes?.grade ?? null);
                                setExamSession((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        currentIndex: idx,
                                        questionStartedAt: Date.now(),
                                      }
                                    : null
                                );
                              }}
                              className={cn(
                                'h-7 rounded px-2.5 font-mono text-xs font-medium tabular-nums transition-colors duration-150 ease-calm',
                                isCur
                                  ? 'bg-surface-elevated text-ink ring-1 ring-accent'
                                  : qRes?.passed
                                  ? 'text-positive'
                                  : 'text-ink-muted hover:text-ink'
                              )}
                            >
                              {idx + 1}
                            </button>
                          );
                        })}
                        <span className="ml-2 truncate text-[13px] font-medium text-ink">
                          {activeScenario.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span className="hidden md:inline text-xs text-ink-muted">
                          Tanpa petunjuk · Tanpa pelengkap otomatis
                        </span>
                        <span
                          className={cn(
                            'font-mono text-sm font-medium tabular-nums',
                            examSession.remainingSeconds <= 30
                              ? 'text-negative'
                              : examSession.remainingSeconds <= 90
                              ? 'text-accent-ink'
                              : 'text-ink'
                          )}
                        >
                          {Math.floor(examSession.remainingSeconds / 60)}:
                          {String(examSession.remainingSeconds % 60).padStart(2, '0')}
                        </span>
                        <button
                          type="button"
                          onClick={() => finalizeExam(examSession)}
                          className="btn-press h-7 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-elevated"
                        >
                          Selesai &amp; nilai
                        </button>
                      </div>
                    </div>

                    <div className="max-h-[36%] shrink-0 overflow-y-auto border-b border-line bg-surface-subtle/40 px-4 py-3">
                      <FormattedText
                        text={activeScenario.lecturerPrompt}
                        className="max-w-[84ch] text-[13px] leading-5 text-ink-secondary"
                      />
                    </div>
                  </>
                )}

                {/* SANDBOX BAR */}
                {mode === 'sandbox' && (
                  <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-subtle px-4">
                    <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
                      <span className="shrink-0 text-xs text-ink-muted">
                        Contoh:
                      </span>
                      {QUICK_SANDBOX_SNIPPETS.map((snip) => (
                        <button
                          key={snip.label}
                          type="button"
                          onClick={() => handleEditorChange(snip.sql)}
                          className="shrink-0 rounded border border-line bg-surface px-2 py-0.5 font-mono text-xs text-ink-secondary transition-colors duration-150 ease-calm hover:border-line-strong hover:text-ink"
                        >
                          {snip.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setDissectorOpen(true)}
                        className="shrink-0 rounded border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-ink-secondary transition-colors duration-150 ease-calm hover:border-line-strong hover:text-ink"
                      >
                        Bedah 6 view
                      </button>
                    </div>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryOpen((v) => !v)}
                        className="btn-press h-7 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
                      >
                        Riwayat ({progress.history.length})
                      </button>

                      {historyOpen && (
                        <div className="absolute right-0 top-9 z-30 w-96 max-w-[90vw] overflow-hidden rounded-xl border border-line-strong bg-surface shadow-xl">
                          <div className="flex items-center justify-between border-b border-line bg-surface-subtle px-4 py-2 text-xs font-medium text-ink">
                            <span>Riwayat eksekusi lokal</span>
                            <button
                              type="button"
                              onClick={() => setHistoryOpen(false)}
                              className="text-ink-muted hover:text-ink"
                            >
                              Tutup
                            </button>
                          </div>
                          <div className="max-h-72 divide-y divide-line overflow-y-auto">
                            {progress.history.length === 0 ? (
                              <p className="p-4 text-center text-xs text-ink-muted">
                                Belum ada riwayat query
                              </p>
                            ) : (
                              progress.history.map((h) => (
                                <button
                                  key={h.id}
                                  type="button"
                                  onClick={() => {
                                    handleEditorChange(h.sql);
                                    setHistoryOpen(false);
                                  }}
                                  className="w-full px-4 py-2 text-left hover:bg-surface-subtle/70"
                                >
                                  <div className="flex items-center justify-between font-mono text-xs tabular-nums text-ink-muted">
                                    <span>
                                      {h.ok ? 'ok' : 'err'} · {h.durationMs} ms
                                    </span>
                                    <span>
                                      {h.rowCount !== null ? `${h.rowCount} baris` : 'dml/ddl'}
                                    </span>
                                  </div>
                                  <p className="mt-1 truncate font-mono text-xs text-ink">
                                    {h.sql}
                                  </p>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* CodeMirror SQL Editor */}
                <div className="flex-1 overflow-hidden bg-surface">
                  <SqlCodeEditor
                    ref={editorRef}
                    value={currentSql}
                    onChange={handleEditorChange}
                    onRun={handleRunQuery}
                    onSubmitGrade={mode !== 'sandbox' ? handleSubmitGrade : undefined}
                    autocompleteEnabled={effectiveAutocomplete}
                    schemaCompletion={schemaCompletion}
                    theme={theme}
                    placeholder={
                      mode === 'exam'
                        ? '-- Mode ujian: ketik query MySQL tanpa pelengkap otomatis'
                        : '-- Tulis query MySQL di sini (klik tabel atau kolom di panel Skema untuk menyisipkan)'
                    }
                  />
                </div>

                {/* Editor Action Toolbar (40px, 1 secondary + 1 primary CTA) */}
                <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-t border-line bg-surface-subtle px-4">
                  <div className="flex items-center gap-3">
                    {mode !== 'exam' && (
                      <button
                        type="button"
                        onClick={() => setDrillAutocomplete((v) => !v)}
                        title="Matikan pelengkap otomatis untuk berlatih mengetik mandiri seperti saat ujian"
                        className="inline-flex h-7 items-center gap-2 rounded px-2 text-xs text-ink-secondary transition-colors duration-150 ease-calm hover:bg-surface-elevated hover:text-ink"
                      >
                        <span>Autocomplete</span>
                        <span
                          className={cn(
                            'font-mono text-xs',
                            drillAutocomplete ? 'text-ink font-medium' : 'text-ink-muted'
                          )}
                        >
                          {drillAutocomplete ? 'aktif' : 'mati'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleEditorChange('')}
                      className="h-7 rounded px-2 text-xs text-ink-muted transition-colors duration-150 ease-calm hover:bg-surface-elevated hover:text-ink"
                    >
                      Bersihkan
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!engineReady}
                      onClick={handleRunQuery}
                      title="Jalankan query (Cmd/Ctrl + Enter)"
                      className="btn-press inline-flex h-8 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-elevated disabled:opacity-50"
                    >
                      <span>Run</span>
                      <kbd className="hidden sm:inline rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-ink-muted">
                        ⌘↵
                      </kbd>
                    </button>

                    {mode !== 'sandbox' && (
                      <button
                        type="button"
                        disabled={!engineReady}
                        onClick={handleSubmitGrade}
                        title="Periksa hasil dengan solusi referensi (Cmd/Ctrl + Shift + Enter)"
                        className="btn-press inline-flex h-8 items-center gap-2 rounded-lg bg-ink px-3.5 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90 disabled:opacity-50"
                      >
                        <span>Submit &amp; Grade</span>
                        <kbd className="hidden sm:inline font-mono text-xs opacity-70">
                          ⌘⇧↵
                        </kbd>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* HORIZONTAL RESIZE DIVIDER */}
              <div
                onMouseDown={startVerticalResize}
                title="Geser untuk mengubah tinggi panel hasil"
                className="h-1 shrink-0 cursor-row-resize bg-line transition-colors duration-150 ease-calm hover:bg-accent/50"
              />

              {/* BOTTOM RIGHT: RESULTS / DIFF GRADING / EXECUTION FLOW */}
              <div
                style={{ height: `${bottomHeightPct}%` }}
                className="shrink-0 overflow-hidden"
              >
                <ResultBottomPane
                  activeTab={bottomTab}
                  onTabChange={setBottomTab}
                  execution={execution}
                  grade={grade}
                  stages={stages}
                  onResetDb={handleResetDb}
                />
              </div>
            </>
          )}
        </main>
      </div>

      {/* =====================================================================
          MODALS (Mini-ERD, Quick Data Peek, View Dissector, Nickname)
      ===================================================================== */}
      <MiniErdModal
        open={erdOpen}
        onOpenChange={setErdOpen}
        rowCounts={rowCounts}
        onPeekTable={handlePeekRelation}
      />

      <DataPeekModal
        open={!!peekTarget}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPeekTarget(null);
        }}
        relationName={peekTarget?.name ?? null}
        totalRows={peekTarget?.totalRows ?? 0}
        sample={peekTarget?.sample ?? { columns: [], values: [] }}
        error={peekTarget?.error}
        onQueryInSandbox={
          mode === 'exam'
            ? undefined
            : (sql) => {
                setMode('sandbox');
                updateProgress((prev) => ({ ...prev, sandboxSql: sql }));
              }
        }
      />

      <ViewDissectorModal
        open={dissectorOpen}
        onOpenChange={setDissectorOpen}
        initialViewName={dissectorInitialView}
        activeViews={activeViews}
        onPeekView={handlePeekRelation}
        onLoadQueryToSandbox={(sql) => {
          setMode('sandbox');
          updateProgress((prev) => ({ ...prev, sandboxSql: sql }));
          if (dbRef.current) {
            const res = executeWorkspaceQuery(dbRef.current, sql);
            setExecution(res);
            setBottomTab('results');
            const last =
              res.tables.length > 0 ? res.tables[res.tables.length - 1] : null;
            if (res.ok && last) {
              setStages(
                buildExecutionBreakdown(
                  dbRef.current,
                  sql,
                  last.values.length,
                  last.columns.length
                )
              );
            }
          }
        }}
      />

      {/* Team Profile Dialog (No greeting headline, no raw backticks, no sparkles) */}
      <Dialog.Root open={nicknameModalOpen} onOpenChange={setNicknameModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line-strong bg-surface p-6 shadow-2xl focus:outline-none">
            <div className="space-y-1">
              <Dialog.Title className="text-base font-medium text-ink">
                Profil latihan tim
              </Dialog.Title>
              <Dialog.Description className="text-xs leading-5 text-ink-muted">
                Database{' '}
                <code className="rounded bg-surface-sunken px-1 py-0.5 font-mono text-xs text-ink">
                  rental_mobil
                </code>{' '}
                berjalan lokal di browser menggunakan IndexedDB
              </Dialog.Description>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = nicknameDraft.trim() || 'Anggota Tim';
                const normalizedRoom = normalizeRoomCode(roomDraft);
                updateProgress((prev) => ({
                  ...prev,
                  nickname: cleaned,
                  roomCode: normalizedRoom,
                }));
                if (typeof window !== 'undefined') {
                  const url = new URL(window.location.href);
                  if (normalizedRoom === 'global') {
                    url.searchParams.delete('room');
                  } else {
                    url.searchParams.set('room', normalizedRoom);
                  }
                  window.history.replaceState({}, '', url.toString());
                }
                setNicknameModalOpen(false);
              }}
              className="mt-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="nickname-input"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Nama panggilan untuk scoreboard tim
                </label>
                <input
                  id="nickname-input"
                  type="text"
                  autoFocus
                  maxLength={32}
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                  placeholder="Rian"
                  className="mt-2 h-9 w-full rounded-lg border border-line-strong bg-surface-subtle px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="room-code-input"
                  className="block text-xs font-medium text-ink-secondary"
                >
                  Kode ruang / kelas <span className="font-normal text-ink-muted">(opsional)</span>
                </label>
                <div className="relative mt-2 flex items-center">
                  <span className="pointer-events-none absolute left-3 font-mono text-xs text-ink-muted">
                    #
                  </span>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={24}
                    value={roomDraft}
                    onChange={(e) => setRoomDraft(e.target.value)}
                    placeholder="global"
                    className="h-9 w-full rounded-lg border border-line-strong bg-surface-subtle pl-7 pr-3 font-mono text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] leading-4 text-ink-muted">
                  Kosongkan untuk masuk Papan Global, atau gunakan kode ruang yang sama dengan teman sekelas (misal <code className="font-mono text-ink-secondary">kelas-a</code>).
                </p>
              </div>

              <div className="flex items-center justify-end gap-2">
                {progress.nickname && (
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="h-9 rounded-lg px-3 text-xs font-medium text-ink-muted hover:text-ink"
                    >
                      Batal
                    </button>
                  </Dialog.Close>
                )}
                <button
                  type="submit"
                  className="btn-press h-9 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                >
                  Simpan
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
