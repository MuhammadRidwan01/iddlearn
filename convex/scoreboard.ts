import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import {
  computeExamRankScore,
  computeTrackCounts,
  examPresetValidator,
  normalizeNickname,
  normalizeRoomCode,
  sanitizeScenarioIds,
  TOTAL_SCENARIOS,
  trackCountsValidator,
} from './validators';

const participantRowValidator = v.object({
  id: v.id('participants'),
  rank: v.number(),
  nickname: v.string(),
  isMe: v.boolean(),
  completedCount: v.number(),
  trackCounts: trackCountsValidator,
  examAttemptsCount: v.number(),
  bestExamScore: v.union(v.number(), v.null()),
  bestExamTotal: v.union(v.number(), v.null()),
  bestExamDurationSeconds: v.union(v.number(), v.null()),
  bestExamPreset: v.union(examPresetValidator, v.null()),
  bestExamAt: v.union(v.number(), v.null()),
  lastExamScore: v.union(v.number(), v.null()),
  lastExamTotal: v.union(v.number(), v.null()),
  lastExamDurationSeconds: v.union(v.number(), v.null()),
  updatedAt: v.number(),
});

const recentExamRowValidator = v.object({
  id: v.id('examAttempts'),
  nickname: v.string(),
  isMe: v.boolean(),
  preset: examPresetValidator,
  score: v.number(),
  total: v.number(),
  durationSeconds: v.number(),
  completedAt: v.number(),
});

function toParticipantRow(
  doc: Doc<'participants'>,
  rank: number,
  viewerDeviceId: string | null
) {
  return {
    id: doc._id,
    rank,
    nickname: doc.nickname,
    isMe: viewerDeviceId !== null && doc.deviceId === viewerDeviceId,
    completedCount: doc.completedCount,
    trackCounts: doc.trackCounts,
    examAttemptsCount: doc.examAttemptsCount,
    bestExamScore: doc.bestExamScore,
    bestExamTotal: doc.bestExamTotal,
    bestExamDurationSeconds: doc.bestExamDurationSeconds,
    bestExamPreset: doc.bestExamPreset,
    bestExamAt: doc.bestExamAt,
    lastExamScore: doc.lastExamScore,
    lastExamTotal: doc.lastExamTotal,
    lastExamDurationSeconds: doc.lastExamDurationSeconds,
    updatedAt: doc.updatedAt,
  };
}

export const syncProgress = mutation({
  args: {
    deviceId: v.string(),
    roomCode: v.string(),
    nickname: v.string(),
    completedScenarioIds: v.array(v.string()),
    bestExam: v.optional(
      v.object({
        score: v.number(),
        total: v.number(),
        durationSeconds: v.number(),
        preset: v.optional(examPresetValidator),
        completedAtMs: v.optional(v.number()),
      })
    ),
    lastExam: v.optional(
      v.object({
        score: v.number(),
        total: v.number(),
        durationSeconds: v.number(),
        completedAtMs: v.optional(v.number()),
      })
    ),
  },
  returns: v.object({
    participantId: v.id('participants'),
    roomCode: v.string(),
    completedScenarioIds: v.array(v.string()),
    completedCount: v.number(),
  }),
  handler: async (ctx, args) => {
    const deviceId = args.deviceId.trim().slice(0, 64);
    if (!deviceId) {
      throw new Error('deviceId tidak boleh kosong');
    }

    const roomCode = normalizeRoomCode(args.roomCode);
    const nickname = normalizeNickname(args.nickname);
    const now = Date.now();

    const existing = await ctx.db
      .query('participants')
      .withIndex('by_room_and_device', (q) =>
        q.eq('roomCode', roomCode).eq('deviceId', deviceId)
      )
      .unique();

    const mergedScenarioIds = sanitizeScenarioIds([
      ...(existing?.completedScenarioIds ?? []),
      ...args.completedScenarioIds,
    ]);
    const trackCounts = computeTrackCounts(mergedScenarioIds);
    const completedCount = mergedScenarioIds.length;

    let examAttemptsCount = existing?.examAttemptsCount ?? 0;
    let examRankScore = existing?.examRankScore ?? -1;
    let bestExamScore = existing?.bestExamScore ?? null;
    let bestExamTotal = existing?.bestExamTotal ?? null;
    let bestExamDurationSeconds = existing?.bestExamDurationSeconds ?? null;
    let bestExamPreset = existing?.bestExamPreset ?? null;
    let bestExamAt = existing?.bestExamAt ?? null;
    let lastExamScore = existing?.lastExamScore ?? null;
    let lastExamTotal = existing?.lastExamTotal ?? null;
    let lastExamDurationSeconds = existing?.lastExamDurationSeconds ?? null;
    let lastExamAt = existing?.lastExamAt ?? null;

    if (args.bestExam && args.bestExam.total > 0) {
      const safeTotal = Math.max(1, Math.min(TOTAL_SCENARIOS, Math.round(args.bestExam.total)));
      const safeScore = Math.max(0, Math.min(safeTotal, Math.round(args.bestExam.score)));
      const safeDur = Math.max(1, Math.min(7200, Math.round(args.bestExam.durationSeconds)));
      const incomingRank = computeExamRankScore(safeScore, safeTotal, safeDur);

      if (examRankScore < 0 || incomingRank > examRankScore) {
        examRankScore = incomingRank;
        bestExamScore = safeScore;
        bestExamTotal = safeTotal;
        bestExamDurationSeconds = safeDur;
        bestExamPreset = args.bestExam.preset ?? bestExamPreset ?? 'total-900';
        bestExamAt = args.bestExam.completedAtMs ?? now;
      }
      if (examAttemptsCount === 0) {
        examAttemptsCount = 1;
      }
    }

    if (args.lastExam && args.lastExam.total > 0 && lastExamScore === null) {
      const safeTotal = Math.max(1, Math.min(TOTAL_SCENARIOS, Math.round(args.lastExam.total)));
      lastExamScore = Math.max(0, Math.min(safeTotal, Math.round(args.lastExam.score)));
      lastExamTotal = safeTotal;
      lastExamDurationSeconds = Math.max(1, Math.min(7200, Math.round(args.lastExam.durationSeconds)));
      lastExamAt = args.lastExam.completedAtMs ?? now;
    }

    if (existing) {
      await ctx.db.patch(existing._id, {
        nickname,
        completedScenarioIds: mergedScenarioIds,
        completedCount,
        trackCounts,
        examAttemptsCount,
        examRankScore,
        bestExamScore,
        bestExamTotal,
        bestExamDurationSeconds,
        bestExamPreset,
        bestExamAt,
        lastExamScore,
        lastExamTotal,
        lastExamDurationSeconds,
        lastExamAt,
        updatedAt: now,
      });

      return {
        participantId: existing._id,
        roomCode,
        completedScenarioIds: mergedScenarioIds,
        completedCount,
      };
    }

    const participantId = await ctx.db.insert('participants', {
      deviceId,
      roomCode,
      nickname,
      completedScenarioIds: mergedScenarioIds,
      completedCount,
      trackCounts,
      examAttemptsCount,
      examRankScore,
      bestExamScore,
      bestExamTotal,
      bestExamDurationSeconds,
      bestExamPreset,
      bestExamAt,
      lastExamScore,
      lastExamTotal,
      lastExamDurationSeconds,
      lastExamAt,
      updatedAt: now,
    });

    return {
      participantId,
      roomCode,
      completedScenarioIds: mergedScenarioIds,
      completedCount,
    };
  },
});

export const recordExamAttempt = mutation({
  args: {
    deviceId: v.string(),
    roomCode: v.string(),
    nickname: v.string(),
    preset: examPresetValidator,
    score: v.number(),
    total: v.number(),
    durationSeconds: v.number(),
    passedScenarioIds: v.array(v.string()),
    completedScenarioIds: v.array(v.string()),
  },
  returns: v.object({
    attemptId: v.id('examAttempts'),
    participantId: v.id('participants'),
    isNewBest: v.boolean(),
    roomCode: v.string(),
  }),
  handler: async (ctx, args) => {
    const deviceId = args.deviceId.trim().slice(0, 64);
    if (!deviceId) {
      throw new Error('deviceId tidak boleh kosong');
    }

    const roomCode = normalizeRoomCode(args.roomCode);
    const nickname = normalizeNickname(args.nickname);
    const now = Date.now();

    const safeTotal = Math.max(1, Math.min(TOTAL_SCENARIOS, Math.round(args.total)));
    const safeScore = Math.max(0, Math.min(safeTotal, Math.round(args.score)));
    const safeDuration = Math.max(1, Math.min(7200, Math.round(args.durationSeconds)));
    const cleanPassedIds = sanitizeScenarioIds(args.passedScenarioIds);

    const attemptId = await ctx.db.insert('examAttempts', {
      roomCode,
      deviceId,
      nickname,
      preset: args.preset,
      score: safeScore,
      total: safeTotal,
      durationSeconds: safeDuration,
      passedScenarioIds: cleanPassedIds,
      completedAt: now,
    });

    const existing = await ctx.db
      .query('participants')
      .withIndex('by_room_and_device', (q) =>
        q.eq('roomCode', roomCode).eq('deviceId', deviceId)
      )
      .unique();

    const mergedScenarioIds = sanitizeScenarioIds([
      ...(existing?.completedScenarioIds ?? []),
      ...args.completedScenarioIds,
      ...cleanPassedIds,
    ]);
    const trackCounts = computeTrackCounts(mergedScenarioIds);
    const completedCount = mergedScenarioIds.length;

    const attemptRankScore = computeExamRankScore(safeScore, safeTotal, safeDuration);
    const isNewBest =
      !existing ||
      existing.examRankScore < 0 ||
      attemptRankScore > existing.examRankScore;

    if (existing) {
      await ctx.db.patch(existing._id, {
        nickname,
        completedScenarioIds: mergedScenarioIds,
        completedCount,
        trackCounts,
        examAttemptsCount: existing.examAttemptsCount + 1,
        examRankScore: isNewBest ? attemptRankScore : existing.examRankScore,
        bestExamScore: isNewBest ? safeScore : existing.bestExamScore,
        bestExamTotal: isNewBest ? safeTotal : existing.bestExamTotal,
        bestExamDurationSeconds: isNewBest
          ? safeDuration
          : existing.bestExamDurationSeconds,
        bestExamPreset: isNewBest ? args.preset : existing.bestExamPreset,
        bestExamAt: isNewBest ? now : existing.bestExamAt,
        lastExamScore: safeScore,
        lastExamTotal: safeTotal,
        lastExamDurationSeconds: safeDuration,
        lastExamAt: now,
        updatedAt: now,
      });

      return {
        attemptId,
        participantId: existing._id,
        isNewBest,
        roomCode,
      };
    }

    const participantId = await ctx.db.insert('participants', {
      deviceId,
      roomCode,
      nickname,
      completedScenarioIds: mergedScenarioIds,
      completedCount,
      trackCounts,
      examAttemptsCount: 1,
      examRankScore: attemptRankScore,
      bestExamScore: safeScore,
      bestExamTotal: safeTotal,
      bestExamDurationSeconds: safeDuration,
      bestExamPreset: args.preset,
      bestExamAt: now,
      lastExamScore: safeScore,
      lastExamTotal: safeTotal,
      lastExamDurationSeconds: safeDuration,
      lastExamAt: now,
      updatedAt: now,
    });

    return {
      attemptId,
      participantId,
      isNewBest: true,
      roomCode,
    };
  },
});

export const getRoomScoreboard = query({
  args: {
    roomCode: v.string(),
    deviceId: v.optional(v.string()),
  },
  returns: v.object({
    roomCode: v.string(),
    summary: v.object({
      participantCount: v.number(),
      examParticipantCount: v.number(),
      avgCompletedCount: v.number(),
      perfectDrillCount: v.number(),
      topExamScore: v.union(v.number(), v.null()),
      topExamTotal: v.union(v.number(), v.null()),
      topExamDurationSeconds: v.union(v.number(), v.null()),
      recentExamCount: v.number(),
    }),
    examLeaderboard: v.array(participantRowValidator),
    drillLeaderboard: v.array(participantRowValidator),
    recentExams: v.array(recentExamRowValidator),
    me: v.union(
      v.object({
        participant: participantRowValidator,
        examRank: v.union(v.number(), v.null()),
        drillRank: v.union(v.number(), v.null()),
      }),
      v.null()
    ),
  }),
  handler: async (ctx, args) => {
    const roomCode = normalizeRoomCode(args.roomCode);
    const viewerDeviceId = args.deviceId?.trim().slice(0, 64) || null;

    const [drillDocs, examDocs, recentExamDocs, meDoc] = await Promise.all([
      ctx.db
        .query('participants')
        .withIndex('by_room_completed', (q) => q.eq('roomCode', roomCode))
        .order('desc')
        .take(100),
      ctx.db
        .query('participants')
        .withIndex('by_room_exam_rank', (q) =>
          q.eq('roomCode', roomCode).gt('examRankScore', -1)
        )
        .order('desc')
        .take(100),
      ctx.db
        .query('examAttempts')
        .withIndex('by_room_completedAt', (q) => q.eq('roomCode', roomCode))
        .order('desc')
        .take(25),
      viewerDeviceId
        ? ctx.db
            .query('participants')
            .withIndex('by_room_and_device', (q) =>
              q.eq('roomCode', roomCode).eq('deviceId', viewerDeviceId)
            )
            .unique()
        : Promise.resolve(null),
    ]);

    const sortedDrill = [...drillDocs].sort((a, b) => {
      if (b.completedCount !== a.completedCount) {
        return b.completedCount - a.completedCount;
      }
      if (b.examRankScore !== a.examRankScore) {
        return b.examRankScore - a.examRankScore;
      }
      return a.updatedAt - b.updatedAt;
    });

    const sortedExam = [...examDocs].sort((a, b) => {
      if (b.examRankScore !== a.examRankScore) {
        return b.examRankScore - a.examRankScore;
      }
      if (b.completedCount !== a.completedCount) {
        return b.completedCount - a.completedCount;
      }
      return (a.bestExamAt ?? a.updatedAt) - (b.bestExamAt ?? b.updatedAt);
    });

    const drillLeaderboard = sortedDrill.map((doc, idx) =>
      toParticipantRow(doc, idx + 1, viewerDeviceId)
    );
    const examLeaderboard = sortedExam.map((doc, idx) =>
      toParticipantRow(doc, idx + 1, viewerDeviceId)
    );

    const recentExams = recentExamDocs.map((attempt) => ({
      id: attempt._id,
      nickname: attempt.nickname,
      isMe: viewerDeviceId !== null && attempt.deviceId === viewerDeviceId,
      preset: attempt.preset,
      score: attempt.score,
      total: attempt.total,
      durationSeconds: attempt.durationSeconds,
      completedAt: attempt.completedAt,
    }));

    const participantCount = sortedDrill.length;
    const examParticipantCount = sortedExam.length;
    const totalCompletedSum = sortedDrill.reduce(
      (acc, d) => acc + d.completedCount,
      0
    );
    const avgCompletedCount =
      participantCount > 0
        ? Math.round((totalCompletedSum / participantCount) * 10) / 10
        : 0;
    const perfectDrillCount = sortedDrill.filter(
      (d) => d.completedCount >= TOTAL_SCENARIOS
    ).length;

    const topExam = sortedExam[0] ?? null;

    let me: {
      participant: ReturnType<typeof toParticipantRow>;
      examRank: number | null;
      drillRank: number | null;
    } | null = null;

    if (meDoc) {
      const drillIdx = sortedDrill.findIndex((d) => d._id === meDoc._id);
      const examIdx = sortedExam.findIndex((d) => d._id === meDoc._id);
      const drillRank = drillIdx >= 0 ? drillIdx + 1 : null;
      const examRank = examIdx >= 0 ? examIdx + 1 : null;
      me = {
        participant: toParticipantRow(meDoc, drillRank ?? 0, viewerDeviceId),
        examRank,
        drillRank,
      };
    }

    return {
      roomCode,
      summary: {
        participantCount,
        examParticipantCount,
        avgCompletedCount,
        perfectDrillCount,
        topExamScore: topExam?.bestExamScore ?? null,
        topExamTotal: topExam?.bestExamTotal ?? null,
        topExamDurationSeconds: topExam?.bestExamDurationSeconds ?? null,
        recentExamCount: recentExams.length,
      },
      examLeaderboard,
      drillLeaderboard,
      recentExams,
      me,
    };
  },
});
