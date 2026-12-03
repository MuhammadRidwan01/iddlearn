'use client';

import React, { useMemo, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  ArrowRight,
  Check,
  Copy,
  RefreshCw,
  Search,
  UserPen,
} from 'lucide-react';
import { SCENARIOS, TRACKS } from '@/data/scenarios';
import { formatDurationShort, normalizeRoomCode } from '@/engine/storage';
import type {
  ExamTimerPreset,
  ScoreboardParticipantRow,
  ScoreboardRoomData,
  ScoreboardTrackCounts,
  UserProgressState,
} from '@/types/studio';
import type { SyncStatus } from '@/components/ScoreboardSyncBridge';
import { cn } from '@/lib/format';

type ScoreboardTabId = 'exam' | 'drill' | 'activity';

interface ScoreboardViewProps {
  convexConfigured: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  board: ScoreboardRoomData | undefined;
  progress: UserProgressState;
  onChangeRoom: (nextRoom: string) => void;
  onOpenProfileModal: () => void;
  onStartExamMode: () => void;
  onBackToDrill: () => void;
  onManualSync: () => void;
}

const TRACK_TOTALS: { key: keyof ScoreboardTrackCounts; label: string; total: number }[] = [
  { key: 'track1', label: 'T1', total: 5 },
  { key: 'track2', label: 'T2', total: 6 },
  { key: 'track3', label: 'T3', total: 5 },
  { key: 'track4', label: 'T4', total: 5 },
  { key: 'track5', label: 'T5', total: 5 },
];

const PRESET_LABEL: Record<ExamTimerPreset, string> = {
  'per-question-180': '3m/soal',
  'total-900': '15m total',
  'total-600': '10m sprint',
};

function formatRelativeTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari lalu`;
}

function buildLocalFallbackBoard(progress: UserProgressState): ScoreboardRoomData {
  const completedSet = new Set(progress.completedScenarioIds);
  const trackCounts: ScoreboardTrackCounts = {
    track1: SCENARIOS.filter((s) => s.trackId === 'track-1' && completedSet.has(s.id)).length,
    track2: SCENARIOS.filter((s) => s.trackId === 'track-2' && completedSet.has(s.id)).length,
    track3: SCENARIOS.filter((s) => s.trackId === 'track-3' && completedSet.has(s.id)).length,
    track4: SCENARIOS.filter((s) => s.trackId === 'track-4' && completedSet.has(s.id)).length,
    track5: SCENARIOS.filter((s) => s.trackId === 'track-5' && completedSet.has(s.id)).length,
  };
  const completedCount =
    trackCounts.track1 +
    trackCounts.track2 +
    trackCounts.track3 +
    trackCounts.track4 +
    trackCounts.track5;

  const hasExam = Boolean(progress.bestExam);
  const now = Date.now();
  const meRow: ScoreboardParticipantRow = {
    id: 'local-me',
    rank: 1,
    nickname: progress.nickname.trim() || 'Kamu (Lokal)',
    isMe: true,
    completedCount,
    trackCounts,
    examAttemptsCount: hasExam ? 1 : 0,
    bestExamScore: progress.bestExam?.score ?? null,
    bestExamTotal: progress.bestExam?.total ?? null,
    bestExamDurationSeconds: progress.bestExam?.durationSeconds ?? null,
    bestExamPreset: progress.bestExam?.preset ?? (hasExam ? 'total-900' : null),
    bestExamAt: progress.bestExam ? Date.parse(progress.bestExam.completedAt) || now : null,
    lastExamScore: progress.lastExam?.score ?? null,
    lastExamTotal: progress.lastExam?.total ?? null,
    lastExamDurationSeconds: progress.lastExam?.durationSeconds ?? null,
    updatedAt: now,
  };

  return {
    roomCode: normalizeRoomCode(progress.roomCode),
    summary: {
      participantCount: 1,
      examParticipantCount: hasExam ? 1 : 0,
      avgCompletedCount: completedCount,
      perfectDrillCount: completedCount >= SCENARIOS.length ? 1 : 0,
      topExamScore: progress.bestExam?.score ?? null,
      topExamTotal: progress.bestExam?.total ?? null,
      topExamDurationSeconds: progress.bestExam?.durationSeconds ?? null,
      recentExamCount: progress.lastExam ? 1 : 0,
    },
    examLeaderboard: hasExam ? [meRow] : [],
    drillLeaderboard: [meRow],
    recentExams: progress.lastExam
      ? [
          {
            id: 'local-exam',
            nickname: meRow.nickname,
            isMe: true,
            preset: progress.lastExam.preset ?? 'total-900',
            score: progress.lastExam.score,
            total: progress.lastExam.total,
            durationSeconds: progress.lastExam.durationSeconds,
            completedAt: Date.parse(progress.lastExam.completedAt) || now,
          },
        ]
      : [],
    me: {
      participant: meRow,
      examRank: hasExam ? 1 : null,
      drillRank: 1,
    },
  };
}

function TrackMasteryMatrix({ counts }: { counts: ScoreboardTrackCounts }) {
  return (
    <div className="flex items-center gap-1.5">
      {TRACK_TOTALS.map((t, idx) => {
        const done = counts[t.key];
        const complete = done >= t.total;
        const started = done > 0 && !complete;
        const trackMeta = TRACKS[idx];
        return (
          <div
            key={t.key}
            title={`${trackMeta?.shortLabel ?? t.label}: ${done}/${t.total} selesai`}
            className={cn(
              'flex h-6 items-center gap-1 rounded border px-1.5 font-mono text-[11px] tabular-nums',
              complete
                ? 'border-positive/40 bg-positive/10 text-positive'
                : started
                ? 'border-accent/40 bg-accent-soft/50 text-accent-ink'
                : 'border-line bg-surface-sunken text-ink-muted'
            )}
          >
            <span className="opacity-75">{t.label}</span>
            <span className="font-medium">
              {done}/{t.total}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ScoreboardView({
  convexConfigured,
  syncStatus,
  syncError,
  board,
  progress,
  onChangeRoom,
  onOpenProfileModal,
  onStartExamMode,
  onBackToDrill,
  onManualSync,
}: ScoreboardViewProps) {
  const [activeTab, setActiveTab] = useState<ScoreboardTabId>('exam');
  const [roomInput, setRoomInput] = useState(
    progress.roomCode === 'global' ? '' : progress.roomCode
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);

  const activeRoom = normalizeRoomCode(progress.roomCode);

  React.useEffect(() => {
    setRoomInput(activeRoom === 'global' ? '' : activeRoom);
  }, [activeRoom]);

  const effectiveBoard: ScoreboardRoomData | undefined = useMemo(() => {
    if (!convexConfigured) {
      return buildLocalFallbackBoard(progress);
    }
    return board;
  }, [convexConfigured, board, progress]);

  const isLoadingLive = convexConfigured && board === undefined;

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredExamRows = useMemo(() => {
    if (!effectiveBoard) return [];
    if (!normalizedSearch) return effectiveBoard.examLeaderboard;
    return effectiveBoard.examLeaderboard.filter((r) =>
      r.nickname.toLowerCase().includes(normalizedSearch)
    );
  }, [effectiveBoard, normalizedSearch]);

  const filteredDrillRows = useMemo(() => {
    if (!effectiveBoard) return [];
    if (!normalizedSearch) return effectiveBoard.drillLeaderboard;
    return effectiveBoard.drillLeaderboard.filter((r) =>
      r.nickname.toLowerCase().includes(normalizedSearch)
    );
  }, [effectiveBoard, normalizedSearch]);

  const filteredRecentExams = useMemo(() => {
    if (!effectiveBoard) return [];
    if (!normalizedSearch) return effectiveBoard.recentExams;
    return effectiveBoard.recentExams.filter((r) =>
      r.nickname.toLowerCase().includes(normalizedSearch)
    );
  }, [effectiveBoard, normalizedSearch]);

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = normalizeRoomCode(roomInput);
    onChangeRoom(next);
  };

  const handleCopyRoomLink = async () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (activeRoom === 'global') {
      url.searchParams.delete('room');
    } else {
      url.searchParams.set('room', activeRoom);
    }
    url.searchParams.set('view', 'scoreboard');
    const shareText = url.toString();

    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedRoomLink(true);
    setTimeout(() => setCopiedRoomLink(false), 2200);
  };

  const statusMeta = !convexConfigured
    ? { dot: 'bg-ink-muted', label: 'Pratinjau lokal · Convex belum terhubung' }
    : syncStatus === 'live'
    ? { dot: 'bg-positive', label: 'Realtime aktif · Convex' }
    : syncStatus === 'syncing'
    ? { dot: 'bg-accent', label: 'Menyinkronkan skor...' }
    : syncStatus === 'error'
    ? { dot: 'bg-negative', label: 'Gagal sinkronisasi' }
    : { dot: 'bg-accent', label: 'Menghubungkan ke Convex...' };

  return (
    <div className="flex flex-1 overflow-y-auto px-6 py-8">
      <div className="mx-auto w-full max-w-5xl space-y-6">
        {/* =================================================================
            HEADER & ROOM CONTROL STRIP
        ================================================================= */}
        <div className="flex flex-col gap-5 border-b border-line pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink-muted">
              <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dot)} />
              <span>{statusMeta.label}</span>
              <span>·</span>
              <span className="text-accent-ink">
                {activeRoom === 'global' ? 'Ruang Global' : `#${activeRoom}`}
              </span>
            </div>
            <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] text-ink">
              Scoreboard live tim
            </h1>
            <p className="max-w-[60ch] text-xs leading-5 text-ink-secondary">
              Peringkat real-time untuk progres 26 skenario Drill lintas 5 track dan rekor simulasi Exam (diurutkan dari skor tertinggi, lalu durasi tercepat).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleRoomSubmit} className="flex items-center gap-1.5">
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-2.5 font-mono text-xs text-ink-muted">
                  #
                </span>
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  maxLength={24}
                  placeholder="global / kode-kelas"
                  aria-label="Kode ruang atau kelas"
                  className="h-8 w-44 rounded-lg border border-line-strong bg-surface-subtle pl-6 pr-2.5 font-mono text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="btn-press h-8 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-elevated"
              >
                Pindah
              </button>
              {activeRoom !== 'global' && (
                <button
                  type="button"
                  onClick={() => onChangeRoom('global')}
                  className="btn-press h-8 rounded-lg px-2.5 text-xs text-ink-muted hover:bg-surface-elevated hover:text-ink"
                >
                  Global
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={handleCopyRoomLink}
              className={cn(
                'btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium hover:border-line-strong',
                copiedRoomLink ? 'text-positive' : 'text-ink-secondary hover:text-ink'
              )}
            >
              {copiedRoomLink ? (
                <Check className="h-3.5 w-3.5 stroke-[1.5]" />
              ) : (
                <Copy className="h-3.5 w-3.5 stroke-[1.5]" />
              )}
              <span>{copiedRoomLink ? 'Tautan tersalin' : 'Tautan ruang'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProfileModal}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface-subtle px-3 text-xs font-medium text-ink-secondary hover:border-line-strong hover:text-ink"
            >
              <UserPen className="h-3.5 w-3.5 stroke-[1.5]" />
              <span className="max-w-[110px] truncate">
                {progress.nickname.trim() || 'Isi nama'}
              </span>
            </button>

            {convexConfigured && (
              <button
                type="button"
                onClick={onManualSync}
                title="Sinkronkan ulang progres lokal ke papan peringkat"
                className="btn-press flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-subtle text-ink-muted hover:border-line-strong hover:text-ink"
              >
                <RefreshCw
                  className={cn(
                    'h-3.5 w-3.5 stroke-[1.5]',
                    syncStatus === 'syncing' && 'animate-spin text-accent'
                  )}
                />
              </button>
            )}
          </div>
        </div>

        {/* =================================================================
            CONNECTION / SETUP NOTICE (ONLY WHEN UNCONFIGURED OR ERROR)
        ================================================================= */}
        {!convexConfigured && (
          <div className="rounded-xl border border-line border-l-2 border-l-accent bg-surface-subtle px-4 py-3 text-xs text-ink-secondary space-y-1.5">
            <p className="font-medium text-ink">
              Mode pratinjau lokal — hubungkan Convex agar skor seluruh tim tersinkron real-time di Vercel
            </p>
            <p className="leading-5">
              Jalankan{' '}
              <code className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-ink">
                npx convex dev
              </code>{' '}
              untuk membuat proyek Convex, lalu pasang{' '}
              <code className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-ink">
                NEXT_PUBLIC_CONVEX_URL
              </code>{' '}
              dan{' '}
              <code className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-ink">
                CONVEX_DEPLOY_KEY
              </code>{' '}
              di Environment Variables Vercel.
            </p>
          </div>
        )}

        {convexConfigured && syncStatus === 'error' && syncError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line border-l-2 border-l-negative bg-surface-subtle px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-medium text-ink">Sinkronisasi scoreboard terkendala</p>
              <p className="font-mono text-ink-muted">{syncError}</p>
            </div>
            <button
              type="button"
              onClick={onManualSync}
              className="btn-press h-7 rounded-lg border border-line-strong bg-surface px-3 font-medium text-ink hover:bg-surface-elevated"
            >
              Coba lagi
            </button>
          </div>
        )}

        {/* =================================================================
            4-CELL TELEMETRY LEDGER
        ================================================================= */}
        <div className="grid grid-cols-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-subtle lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-4 space-y-1">
            <p className="text-xs text-ink-muted">Peserta di ruang</p>
            <p className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
              {isLoadingLive ? '—' : effectiveBoard?.summary.participantCount ?? 0}
            </p>
            <p className="font-mono text-[11px] tabular-nums text-ink-secondary">
              {isLoadingLive
                ? 'memuat data...'
                : `${effectiveBoard?.summary.examParticipantCount ?? 0} sudah ikut exam`}
            </p>
          </div>

          <div className="p-4 space-y-1">
            <p className="text-xs text-ink-muted">Rekor exam ruang</p>
            <p className="font-mono text-2xl font-medium leading-none tabular-nums text-accent-ink">
              {isLoadingLive
                ? '—'
                : effectiveBoard?.summary.topExamScore !== null &&
                  effectiveBoard?.summary.topExamScore !== undefined
                ? `${effectiveBoard.summary.topExamScore}/${effectiveBoard.summary.topExamTotal ?? 5}`
                : '—'}
            </p>
            <p className="font-mono text-[11px] tabular-nums text-ink-secondary">
              {effectiveBoard?.summary.topExamDurationSeconds
                ? `tercepat ${formatDurationShort(
                    effectiveBoard.summary.topExamDurationSeconds
                  )}`
                : 'belum ada catatan exam'}
            </p>
          </div>

          <div className="p-4 space-y-1">
            <p className="text-xs text-ink-muted">Rata-rata drill</p>
            <p className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
              {isLoadingLive
                ? '—'
                : `${effectiveBoard?.summary.avgCompletedCount ?? 0}/${SCENARIOS.length}`}
            </p>
            <p className="font-mono text-[11px] tabular-nums text-ink-secondary">
              {isLoadingLive
                ? 'menghitung...'
                : `${effectiveBoard?.summary.perfectDrillCount ?? 0} tuntas 26/26`}
            </p>
          </div>

          <div className="p-4 space-y-1">
            <p className="text-xs text-ink-muted">Posisi kamu</p>
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-2xl font-medium leading-none tabular-nums text-ink">
                {effectiveBoard?.me?.examRank
                  ? `#${effectiveBoard.me.examRank}`
                  : effectiveBoard?.me?.drillRank
                  ? `#${effectiveBoard.me.drillRank}`
                  : '—'}
              </span>
              <span className="font-mono text-[11px] text-ink-muted">
                {effectiveBoard?.me?.examRank
                  ? 'Exam'
                  : effectiveBoard?.me?.drillRank
                  ? 'Drill'
                  : 'belum masuk'}
              </span>
            </div>
            <p className="font-mono text-[11px] tabular-nums text-ink-secondary">
              {effectiveBoard?.me
                ? `Drill #${effectiveBoard.me.drillRank ?? '>100'} · ${effectiveBoard.me.participant.completedCount}/${SCENARIOS.length}`
                : progress.nickname.trim()
                ? 'sedang menyinkronkan profil'
                : 'isi nama untuk bergabung'}
            </p>
          </div>
        </div>

        {/* =================================================================
            MAIN TABS: EXAM RANKING / DRILL PROGRESS / LIVE EXAM FEED
        ================================================================= */}
        <Tabs.Root
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as ScoreboardTabId)}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
            <Tabs.List
              aria-label="Tampilan papan peringkat"
              className="flex items-center gap-5"
            >
              <Tabs.Trigger
                value="exam"
                className={cn(
                  'inline-flex h-10 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                  activeTab === 'exam'
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                )}
              >
                <span>Peringkat Exam</span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {effectiveBoard?.examLeaderboard.length ?? 0}
                </span>
              </Tabs.Trigger>

              <Tabs.Trigger
                value="drill"
                className={cn(
                  'inline-flex h-10 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                  activeTab === 'drill'
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                )}
              >
                <span>Progres Drill</span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {effectiveBoard?.drillLeaderboard.length ?? 0}
                </span>
              </Tabs.Trigger>

              <Tabs.Trigger
                value="activity"
                className={cn(
                  'inline-flex h-10 items-center gap-2 border-b-2 text-[13px] font-medium transition-colors duration-150 ease-calm',
                  activeTab === 'activity'
                    ? 'border-accent text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                )}
              >
                <span>Riwayat Exam Live</span>
                <span className="font-mono text-xs tabular-nums text-ink-muted">
                  {effectiveBoard?.recentExams.length ?? 0}
                </span>
              </Tabs.Trigger>
            </Tabs.List>

            <div className="relative mb-2 sm:mb-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 stroke-[1.5] text-ink-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari peserta..."
                className="h-8 w-48 rounded-lg border border-line bg-surface-subtle pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* ---------------------------------------------------------------
              TAB 1: EXAM LEADERBOARD
          --------------------------------------------------------------- */}
          <Tabs.Content value="exam" className="focus:outline-none">
            {isLoadingLive ? (
              <div className="rounded-xl border border-line bg-surface-subtle p-10 text-center text-xs text-ink-muted">
                Memuat papan peringkat Exam secara real-time...
              </div>
            ) : filteredExamRows.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle px-6 py-12 text-center space-y-3">
                <p className="text-sm font-medium text-ink">
                  {normalizedSearch
                    ? `Tidak ada peserta exam yang cocok dengan "${searchQuery}"`
                    : 'Belum ada skor simulasi Exam di ruang ini'}
                </p>
                <p className="mx-auto max-w-md text-xs leading-5 text-ink-muted">
                  Selesaikan 5 soal lintas track pada mode Exam untuk mencatat rekor skor dan kecepatan pengerjaan pertama di ruang{' '}
                  <code className="font-mono text-ink">#{activeRoom}</code>.
                </p>
                {!normalizedSearch && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onStartExamMode}
                      className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                    >
                      <span>Mulai simulasi Exam</span>
                      <ArrowRight className="h-3.5 w-3.5 stroke-[1.5]" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
                      <th className="w-14 px-4 py-2.5 text-right font-mono font-normal">
                        #
                      </th>
                      <th className="px-4 py-2.5 font-normal">Peserta</th>
                      <th className="px-4 py-2.5 font-normal">Rekor skor</th>
                      <th className="px-4 py-2.5 text-right font-normal">Durasi</th>
                      <th className="hidden sm:table-cell px-4 py-2.5 font-normal">
                        Preset
                      </th>
                      <th className="hidden md:table-cell px-4 py-2.5 text-right font-normal">
                        Drill
                      </th>
                      <th className="hidden lg:table-cell px-4 py-2.5 text-right font-normal">
                        Percobaan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredExamRows.map((row) => {
                      const score = row.bestExamScore ?? 0;
                      const total = row.bestExamTotal ?? 5;
                      const isPerfect = total > 0 && score >= total;
                      const pct = total > 0 ? Math.round((score / total) * 100) : 0;

                      return (
                        <tr
                          key={row.id}
                          className={cn(
                            'transition-colors duration-150 ease-calm hover:bg-surface-subtle/60',
                            row.isMe && 'bg-surface-elevated/60'
                          )}
                        >
                          <td
                            className={cn(
                              'px-4 py-3 text-right font-mono tabular-nums',
                              row.isMe && 'border-l-2 border-l-accent',
                              row.rank === 1
                                ? 'font-semibold text-accent-ink'
                                : row.rank <= 3
                                ? 'font-medium text-ink'
                                : 'text-ink-muted'
                            )}
                          >
                            {String(row.rank).padStart(2, '0')}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-ink">
                                {row.nickname}
                              </span>
                              {row.isMe && (
                                <span className="rounded border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent-ink">
                                  kamu
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <span
                                className={cn(
                                  'w-10 font-mono font-medium tabular-nums',
                                  isPerfect ? 'text-positive' : 'text-ink'
                                )}
                              >
                                {score}/{total}
                              </span>
                              <div className="hidden sm:block h-1.5 w-20 overflow-hidden rounded bg-surface-sunken">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={cn(
                                    'h-full rounded',
                                    isPerfect ? 'bg-positive' : 'bg-accent'
                                  )}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                            {row.bestExamDurationSeconds !== null
                              ? formatDurationShort(row.bestExamDurationSeconds)
                              : '—'}
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3 font-mono text-ink-muted">
                            {row.bestExamPreset
                              ? PRESET_LABEL[row.bestExamPreset]
                              : '—'}
                          </td>
                          <td className="hidden md:table-cell px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                            {row.completedCount}/{SCENARIOS.length}
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3 text-right font-mono tabular-nums text-ink-muted">
                            {row.examAttemptsCount}×
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tabs.Content>

          {/* ---------------------------------------------------------------
              TAB 2: DRILL LEADERBOARD (26 SOAL + 5 TRACK MATRIX)
          --------------------------------------------------------------- */}
          <Tabs.Content value="drill" className="focus:outline-none">
            {isLoadingLive ? (
              <div className="rounded-xl border border-line bg-surface-subtle p-10 text-center text-xs text-ink-muted">
                Memuat progres Drill 26 skenario...
              </div>
            ) : filteredDrillRows.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle px-6 py-12 text-center space-y-3">
                <p className="text-sm font-medium text-ink">
                  {normalizedSearch
                    ? `Tidak ada peserta yang cocok dengan "${searchQuery}"`
                    : 'Belum ada peserta tercatat di ruang ini'}
                </p>
                <p className="mx-auto max-w-md text-xs leading-5 text-ink-muted">
                  Isi nama profil dan selesaikan minimal satu skenario Drill untuk muncul di papan progres tim.
                </p>
                {!normalizedSearch && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onBackToDrill}
                      className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-xs font-medium text-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:opacity-90"
                    >
                      <span>Buka latihan Drill</span>
                      <ArrowRight className="h-3.5 w-3.5 stroke-[1.5]" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle text-xs text-ink-muted">
                      <th className="w-14 px-4 py-2.5 text-right font-mono font-normal">
                        #
                      </th>
                      <th className="px-4 py-2.5 font-normal">Peserta</th>
                      <th className="hidden lg:table-cell px-4 py-2.5 font-normal">
                        Penguasaan 5 Track
                      </th>
                      <th className="px-4 py-2.5 font-normal">Progres Drill</th>
                      <th className="hidden sm:table-cell px-4 py-2.5 text-right font-normal">
                        Rekor Exam
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredDrillRows.map((row) => {
                      const pct = Math.round(
                        (row.completedCount / SCENARIOS.length) * 100
                      );
                      const isComplete = row.completedCount >= SCENARIOS.length;

                      return (
                        <tr
                          key={row.id}
                          className={cn(
                            'transition-colors duration-150 ease-calm hover:bg-surface-subtle/60',
                            row.isMe && 'bg-surface-elevated/60'
                          )}
                        >
                          <td
                            className={cn(
                              'px-4 py-3 text-right font-mono tabular-nums',
                              row.isMe && 'border-l-2 border-l-accent',
                              row.rank === 1
                                ? 'font-semibold text-accent-ink'
                                : row.rank <= 3
                                ? 'font-medium text-ink'
                                : 'text-ink-muted'
                            )}
                          >
                            {String(row.rank).padStart(2, '0')}
                          </td>
                          <td className="px-4 py-3">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-ink">
                                  {row.nickname}
                                </span>
                                {row.isMe && (
                                  <span className="rounded border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent-ink">
                                    kamu
                                  </span>
                                )}
                              </div>
                              <p className="font-mono text-[11px] text-ink-muted">
                                aktif {formatRelativeTime(row.updatedAt)}
                              </p>
                            </div>
                          </td>
                          <td className="hidden lg:table-cell px-4 py-3">
                            <TrackMasteryMatrix counts={row.trackCounts} />
                          </td>
                          <td className="px-4 py-3">
                            <div className="w-36 space-y-1">
                              <div className="flex items-center justify-between font-mono tabular-nums">
                                <span
                                  className={cn(
                                    'font-medium',
                                    isComplete ? 'text-positive' : 'text-ink'
                                  )}
                                >
                                  {row.completedCount}/{SCENARIOS.length}
                                </span>
                                <span className="text-ink-muted">{pct}%</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded bg-surface-sunken">
                                <div
                                  style={{ width: `${pct}%` }}
                                  className={cn(
                                    'h-full rounded transition-[width] duration-300 ease-calm',
                                    isComplete ? 'bg-positive' : 'bg-accent'
                                  )}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3 text-right font-mono tabular-nums text-ink-secondary">
                            {row.bestExamScore !== null &&
                            row.bestExamDurationSeconds !== null ? (
                              <span>
                                <span className="font-medium text-ink">
                                  {row.bestExamScore}/{row.bestExamTotal ?? 5}
                                </span>{' '}
                                <span className="text-ink-muted">
                                  · {formatDurationShort(row.bestExamDurationSeconds)}
                                </span>
                              </span>
                            ) : (
                              <span className="text-ink-muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tabs.Content>

          {/* ---------------------------------------------------------------
              TAB 3: RECENT EXAM SUBMISSIONS FEED
          --------------------------------------------------------------- */}
          <Tabs.Content value="activity" className="focus:outline-none">
            {isLoadingLive ? (
              <div className="rounded-xl border border-line bg-surface-subtle p-10 text-center text-xs text-ink-muted">
                Memuat riwayat pengerjaan Exam terbaru...
              </div>
            ) : filteredRecentExams.length === 0 ? (
              <div className="rounded-xl border border-line bg-surface-subtle px-6 py-12 text-center space-y-2">
                <p className="text-sm font-medium text-ink">
                  Belum ada riwayat submit Exam di ruang ini
                </p>
                <p className="text-xs text-ink-muted">
                  Setiap kali anggota tim menyelesaikan simulasi Exam, hasilnya langsung tampil di sini tanpa perlu refresh.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {filteredRecentExams.map((item) => {
                  const isPerfect = item.total > 0 && item.score >= item.total;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs',
                        item.isMe && 'border-l-2 border-l-accent bg-surface-elevated/40'
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            'w-10 shrink-0 font-mono text-sm font-medium tabular-nums',
                            isPerfect ? 'text-positive' : 'text-ink'
                          )}
                        >
                          {item.score}/{item.total}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium text-ink">
                              {item.nickname}
                            </span>
                            {item.isMe && (
                              <span className="rounded border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-accent-ink">
                                kamu
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {PRESET_LABEL[item.preset]} · durasi{' '}
                            {formatDurationShort(item.durationSeconds)}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-muted">
                        {formatRelativeTime(item.completedAt)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Tabs.Content>
        </Tabs.Root>
      </div>
    </div>
  );
}
