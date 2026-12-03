import { v } from 'convex/values';

export const examPresetValidator = v.union(
  v.literal('per-question-180'),
  v.literal('total-900'),
  v.literal('total-600')
);

export const trackCountsValidator = v.object({
  track1: v.number(),
  track2: v.number(),
  track3: v.number(),
  track4: v.number(),
  track5: v.number(),
});

export type TrackCountKey = 'track1' | 'track2' | 'track3' | 'track4' | 'track5';

export const SCENARIO_TRACK_MAP: Record<string, TrackCountKey> = {
  't1-01': 'track1',
  't1-02': 'track1',
  't1-03': 'track1',
  't1-04': 'track1',
  't1-05': 'track1',
  't2-01': 'track2',
  't2-02': 'track2',
  't2-03': 'track2',
  't2-04': 'track2',
  't2-05': 'track2',
  't2-06': 'track2',
  't3-01': 'track3',
  't3-02': 'track3',
  't3-03': 'track3',
  't3-04': 'track3',
  't3-05': 'track3',
  't4-01': 'track4',
  't4-02': 'track4',
  't4-03': 'track4',
  't4-04': 'track4',
  't4-05': 'track4',
  't5-01': 'track5',
  't5-02': 'track5',
  't5-03': 'track5',
  't5-04': 'track5',
  't5-05': 'track5',
};

export const TOTAL_SCENARIOS = Object.keys(SCENARIO_TRACK_MAP).length;

export function normalizeRoomCode(raw?: string | null): string {
  if (!raw) return 'global';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return cleaned || 'global';
}

export function normalizeNickname(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
  return cleaned || 'Anggota Tim';
}

export function sanitizeScenarioIds(ids: string[]): string[] {
  const seen = new Set<string>();
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(SCENARIO_TRACK_MAP, id)) {
      seen.add(id);
    }
  }
  return Array.from(seen).sort();
}

export function computeTrackCounts(ids: string[]): {
  track1: number;
  track2: number;
  track3: number;
  track4: number;
  track5: number;
} {
  const counts = {
    track1: 0,
    track2: 0,
    track3: 0,
    track4: 0,
    track5: 0,
  };
  for (const id of ids) {
    const key = SCENARIO_TRACK_MAP[id];
    if (key) {
      counts[key] += 1;
    }
  }
  return counts;
}

/**
 * Monotonic composite score so index order("desc") ranks higher accuracy first,
 * then faster completion time. Returns -1 when no exam has been attempted.
 */
export function computeExamRankScore(
  score: number,
  total: number,
  durationSeconds: number
): number {
  const safeTotal = Math.max(1, Math.round(total));
  const safeScore = Math.max(0, Math.min(safeTotal, Math.round(score)));
  const safeDuration = Math.max(1, Math.min(99999, Math.round(durationSeconds)));
  const accuracyBasis = Math.round((safeScore / safeTotal) * 1000);
  const speedBonus = 99999 - safeDuration;
  return accuracyBasis * 100_000 + speedBonus;
}
