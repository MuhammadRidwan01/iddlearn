import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { examPresetValidator, trackCountsValidator } from './validators';

export default defineSchema({
  participants: defineTable({
    deviceId: v.string(),
    roomCode: v.string(),
    nickname: v.string(),
    completedScenarioIds: v.array(v.string()),
    completedCount: v.number(),
    trackCounts: trackCountsValidator,
    examAttemptsCount: v.number(),
    examRankScore: v.number(),
    bestExamScore: v.union(v.number(), v.null()),
    bestExamTotal: v.union(v.number(), v.null()),
    bestExamDurationSeconds: v.union(v.number(), v.null()),
    bestExamPreset: v.union(examPresetValidator, v.null()),
    bestExamAt: v.union(v.number(), v.null()),
    lastExamScore: v.union(v.number(), v.null()),
    lastExamTotal: v.union(v.number(), v.null()),
    lastExamDurationSeconds: v.union(v.number(), v.null()),
    lastExamAt: v.union(v.number(), v.null()),
    updatedAt: v.number(),
  })
    .index('by_room_and_device', ['roomCode', 'deviceId'])
    .index('by_room_completed', ['roomCode', 'completedCount', 'updatedAt'])
    .index('by_room_exam_rank', ['roomCode', 'examRankScore', 'updatedAt']),

  examAttempts: defineTable({
    roomCode: v.string(),
    deviceId: v.string(),
    nickname: v.string(),
    preset: examPresetValidator,
    score: v.number(),
    total: v.number(),
    durationSeconds: v.number(),
    passedScenarioIds: v.array(v.string()),
    completedAt: v.number(),
  })
    .index('by_room_completedAt', ['roomCode', 'completedAt'])
    .index('by_room_device_completedAt', ['roomCode', 'deviceId', 'completedAt']),
});
