import type { SafetyWarning } from '@/engine/mysqlShim';

export type TrackId = 'track-1' | 'track-2' | 'track-3' | 'track-4' | 'track-5';
export type ScenarioCategory = 'SELECT' | 'DML' | 'VIEW';
export type Difficulty = 'Dasar' | 'Menengah' | 'Mahir';
export type StudioMode = 'drill' | 'exam' | 'sandbox' | 'database' | 'scoreboard';
export type ExamTimerPreset = 'per-question-180' | 'total-900' | 'total-600';

export interface Scenario {
  id: string;
  trackId: TrackId;
  order: number;
  title: string;
  lecturerPrompt: string;
  difficulty: Difficulty;
  category: ScenarioCategory;
  concepts: string[];
  starterSql?: string;
  referenceQuery: string;
  /** Required for VIEW scenarios */
  targetViewName?: string;
  /** Required for DML scenarios to inspect mutated rows */
  assertionQuery?: string;
  expectedAffectedRows?: number;
  /** Enforce exact column alias names in SELECT/VIEW grading */
  strictColumnNames?: boolean;
  /** Enforce exact row order (enable when prompt explicitly asks ORDER BY) */
  checkOrder?: boolean;
  /** Reject UPDATE/DELETE without WHERE */
  requireWhereClause?: boolean;
  hints: [string, string, string];
  explanation: string;
  commonTrap?: string;
}

export interface TrackMeta {
  id: TrackId;
  shortLabel: string;
  title: string;
  focus: string;
}

export interface QueryResultTable {
  columns: string[];
  values: (string | number | Uint8Array | null)[][];
}

export interface ExecutionResult {
  ok: boolean;
  tables: QueryResultTable[];
  affectedRows: number;
  executionTimeMs: number;
  rewrittenSql: string;
  wasRewritten: boolean;
  rewriteNotes: string[];
  warnings: SafetyWarning[];
  createsOrDropsView: boolean;
  error?: string;
}

export interface CellMismatch {
  rowIndex: number;
  columnName: string;
  actual: string;
  expected: string;
}

export interface GradeResult {
  passed: boolean;
  summary: string;
  details: string[];
  trapHint?: string;
  expectedColumns?: string[];
  actualColumns?: string[];
  expectedRowCount?: number;
  actualRowCount?: number;
  sampleMismatches?: CellMismatch[];
  expectedPreview?: QueryResultTable;
  actualPreview?: QueryResultTable;
  executionTimeMs: number;
}

export interface ExecutionStage {
  stepOrder: number;
  clause: 'FROM' | 'JOIN' | 'WHERE' | 'GROUP BY' | 'HAVING' | 'SELECT' | 'ORDER BY' | 'LIMIT';
  snippet: string;
  rowCount: number | null;
  rowLabel: string;
  explanation: string;
}

export interface QueryHistoryEntry {
  id: string;
  sql: string;
  timestamp: number;
  mode: StudioMode;
  rowCount: number | null;
  ok: boolean;
  durationMs: number;
}

export interface ExamAttemptSummary {
  score: number;
  total: number;
  durationSeconds: number;
  completedAt: string;
  preset?: ExamTimerPreset;
  perQuestion: {
    scenarioId: string;
    title: string;
    passed: boolean;
    secondsSpent: number;
  }[];
}

export interface UserProgressState {
  nickname: string;
  roomCode: string;
  completedScenarioIds: string[];
  bestExam?: ExamAttemptSummary;
  lastExam?: ExamAttemptSummary;
  savedQueriesByScenario: Record<string, string>;
  sandboxSql: string;
  history: QueryHistoryEntry[];
}

export interface ScoreboardTrackCounts {
  track1: number;
  track2: number;
  track3: number;
  track4: number;
  track5: number;
}

export interface ScoreboardParticipantRow {
  id: string;
  rank: number;
  nickname: string;
  isMe: boolean;
  completedCount: number;
  trackCounts: ScoreboardTrackCounts;
  examAttemptsCount: number;
  bestExamScore: number | null;
  bestExamTotal: number | null;
  bestExamDurationSeconds: number | null;
  bestExamPreset: ExamTimerPreset | null;
  bestExamAt: number | null;
  lastExamScore: number | null;
  lastExamTotal: number | null;
  lastExamDurationSeconds: number | null;
  updatedAt: number;
}

export interface ScoreboardRecentExamRow {
  id: string;
  nickname: string;
  isMe: boolean;
  preset: ExamTimerPreset;
  score: number;
  total: number;
  durationSeconds: number;
  completedAt: number;
}

export interface ScoreboardRoomData {
  roomCode: string;
  summary: {
    participantCount: number;
    examParticipantCount: number;
    avgCompletedCount: number;
    perfectDrillCount: number;
    topExamScore: number | null;
    topExamTotal: number | null;
    topExamDurationSeconds: number | null;
    recentExamCount: number;
  };
  examLeaderboard: ScoreboardParticipantRow[];
  drillLeaderboard: ScoreboardParticipantRow[];
  recentExams: ScoreboardRecentExamRow[];
  me: {
    participant: ScoreboardParticipantRow;
    examRank: number | null;
    drillRank: number | null;
  } | null;
}

