'use client';

import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import type {
  ExamAttemptSummary,
  ExamTimerPreset,
  ScoreboardRoomData,
} from '@/types/studio';

export type SyncStatus = 'offline' | 'connecting' | 'syncing' | 'live' | 'error';

export interface RecordExamPayload {
  preset: ExamTimerPreset;
  score: number;
  total: number;
  durationSeconds: number;
  passedScenarioIds: string[];
  completedScenarioIds: string[];
}

export interface ScoreboardSyncHandle {
  recordExam: (payload: RecordExamPayload) => Promise<boolean>;
  forceSync: () => Promise<boolean>;
}

interface ScoreboardSyncBridgeProps {
  deviceId: string;
  nickname: string;
  roomCode: string;
  completedScenarioIds: string[];
  bestExam?: ExamAttemptSummary;
  lastExam?: ExamAttemptSummary;
  onBoardChange: (board: ScoreboardRoomData | undefined) => void;
  onSyncStatusChange: (status: SyncStatus, errorMessage?: string | null) => void;
  onMergedCompletedIds?: (ids: string[]) => void;
}

export const ScoreboardSyncBridge = forwardRef<
  ScoreboardSyncHandle,
  ScoreboardSyncBridgeProps
>(function ScoreboardSyncBridge(
  {
    deviceId,
    nickname,
    roomCode,
    completedScenarioIds,
    bestExam,
    lastExam,
    onBoardChange,
    onSyncStatusChange,
    onMergedCompletedIds,
  },
  ref
) {
  const syncProgressMutation = useMutation(api.scoreboard.syncProgress);
  const recordExamMutation = useMutation(api.scoreboard.recordExamAttempt);

  const board = useQuery(
    api.scoreboard.getRoomScoreboard,
    roomCode
      ? {
          roomCode,
          deviceId: deviceId || undefined,
        }
      : 'skip'
  );

  const lastSyncedSignatureRef = useRef<string>('');
  const latestPropsRef = useRef({
    deviceId,
    nickname,
    roomCode,
    completedScenarioIds,
    bestExam,
    lastExam,
  });
  latestPropsRef.current = {
    deviceId,
    nickname,
    roomCode,
    completedScenarioIds,
    bestExam,
    lastExam,
  };

  useEffect(() => {
    onBoardChange(board as ScoreboardRoomData | undefined);
    if (board !== undefined) {
      onSyncStatusChange('live', null);
    } else {
      onSyncStatusChange('connecting', null);
    }
  }, [board, onBoardChange, onSyncStatusChange]);

  const executeSync = async (bypassDedup = false): Promise<boolean> => {
    const p = latestPropsRef.current;
    const trimmedName = p.nickname.trim();
    if (!p.deviceId || !trimmedName) {
      return false;
    }

    const sortedCompleted = [...p.completedScenarioIds].sort();
    const sig = JSON.stringify({
      d: p.deviceId,
      r: p.roomCode,
      n: trimmedName,
      c: sortedCompleted,
      b: p.bestExam
        ? `${p.bestExam.score}/${p.bestExam.total}@${p.bestExam.durationSeconds}`
        : null,
    });

    if (!bypassDedup && sig === lastSyncedSignatureRef.current) {
      return true;
    }

    onSyncStatusChange('syncing', null);
    try {
      const bestExamCompletedMs = p.bestExam?.completedAt
        ? Date.parse(p.bestExam.completedAt)
        : undefined;
      const lastExamCompletedMs = p.lastExam?.completedAt
        ? Date.parse(p.lastExam.completedAt)
        : undefined;

      const res = await syncProgressMutation({
        deviceId: p.deviceId,
        roomCode: p.roomCode,
        nickname: trimmedName,
        completedScenarioIds: sortedCompleted,
        bestExam: p.bestExam
          ? {
              score: p.bestExam.score,
              total: p.bestExam.total,
              durationSeconds: p.bestExam.durationSeconds,
              preset: p.bestExam.preset,
              completedAtMs: Number.isFinite(bestExamCompletedMs)
                ? bestExamCompletedMs
                : undefined,
            }
          : undefined,
        lastExam: p.lastExam
          ? {
              score: p.lastExam.score,
              total: p.lastExam.total,
              durationSeconds: p.lastExam.durationSeconds,
              completedAtMs: Number.isFinite(lastExamCompletedMs)
                ? lastExamCompletedMs
                : undefined,
            }
          : undefined,
      });

      lastSyncedSignatureRef.current = sig;
      onSyncStatusChange('live', null);

      if (
        onMergedCompletedIds &&
        res.completedScenarioIds.length > sortedCompleted.length
      ) {
        onMergedCompletedIds(res.completedScenarioIds);
      }
      return true;
    } catch (err) {
      onSyncStatusChange(
        'error',
        err instanceof Error ? err.message : 'Gagal menyinkronkan ke Convex'
      );
      return false;
    }
  };

  useImperativeHandle(ref, () => ({
    forceSync: () => executeSync(true),
    recordExam: async (payload: RecordExamPayload) => {
      const p = latestPropsRef.current;
      if (!p.deviceId) return false;
      const cleanName = p.nickname.trim() || 'Anggota Tim';
      onSyncStatusChange('syncing', null);
      try {
        await recordExamMutation({
          deviceId: p.deviceId,
          roomCode: p.roomCode,
          nickname: cleanName,
          preset: payload.preset,
          score: payload.score,
          total: payload.total,
          durationSeconds: payload.durationSeconds,
          passedScenarioIds: payload.passedScenarioIds,
          completedScenarioIds: payload.completedScenarioIds,
        });
        onSyncStatusChange('live', null);
        return true;
      } catch (err) {
        onSyncStatusChange(
          'error',
          err instanceof Error ? err.message : 'Gagal mengirim skor ujian'
        );
        return false;
      }
    },
  }));

  const completedKey = [...completedScenarioIds].sort().join(',');
  const bestExamKey = bestExam
    ? `${bestExam.score}-${bestExam.total}-${bestExam.durationSeconds}`
    : '';

  useEffect(() => {
    if (!deviceId || !nickname.trim()) return;
    const timer = window.setTimeout(() => {
      void executeSync(false);
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, nickname, roomCode, completedKey, bestExamKey]);

  return null;
});
