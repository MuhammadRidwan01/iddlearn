import type { TrackMeta, Scenario, UserProgressState, ExamAttemptSummary, QueryHistoryEntry } from '@/types/studio';

const IDB_NAME = 'sql_studio_rental_mobil_db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'workspace_sqlite_v1';
const LS_PROGRESS_KEY = 'sql_studio_progress_v1';
const LS_THEME_KEY = 'sql_studio_theme_v1';
const LS_DEVICE_ID_KEY = 'sql_studio_device_id_v1';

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

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = window.localStorage.getItem(LS_DEVICE_ID_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const generated =
      typeof window.crypto !== 'undefined' && typeof window.crypto.randomUUID === 'function'
        ? window.crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(LS_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadDbSnapshotFromIdb(): Promise<Uint8Array | null> {
  try {
    const db = await openIdb();
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_KEY);
      getReq.onsuccess = () => {
        const res = getReq.result;
        if (res instanceof Uint8Array) {
          resolve(res);
        } else if (res instanceof ArrayBuffer) {
          resolve(new Uint8Array(res));
        } else {
          resolve(null);
        }
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {
    return null;
  }
}

export async function saveDbSnapshotToIdb(bytes: Uint8Array): Promise<boolean> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(bytes, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    return false;
  }
}

export async function clearDbSnapshotFromIdb(): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export const DEFAULT_PROGRESS_STATE: UserProgressState = {
  nickname: '',
  roomCode: 'global',
  completedScenarioIds: [],
  savedQueriesByScenario: {},
  sandboxSql: `-- Sandbox Bebas (rental_mobil)\n-- Coba jalankan SHOW FULL TABLES; atau kueri ke view bawaan:\nSELECT id_rental, nama_pelanggan, mobil, status_pembayaran, sisa_tagihan\nFROM v_tagihan_pembayaran_rental\nWHERE status_pembayaran <> 'Lunas'\nORDER BY sisa_tagihan DESC;`,
  history: [],
};

export function loadProgressState(): UserProgressState {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS_STATE;
  try {
    const raw = window.localStorage.getItem(LS_PROGRESS_KEY);
    if (!raw) return DEFAULT_PROGRESS_STATE;
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    return {
      nickname: parsed.nickname ?? '',
      roomCode: normalizeRoomCode(parsed.roomCode),
      completedScenarioIds: Array.isArray(parsed.completedScenarioIds)
        ? parsed.completedScenarioIds
        : [],
      bestExam: parsed.bestExam,
      lastExam: parsed.lastExam,
      savedQueriesByScenario: parsed.savedQueriesByScenario ?? {},
      sandboxSql: parsed.sandboxSql ?? DEFAULT_PROGRESS_STATE.sandboxSql,
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 40) : [],
    };
  } catch {
    return DEFAULT_PROGRESS_STATE;
  }
}

export function saveProgressState(state: UserProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    const capped: UserProgressState = {
      ...state,
      history: state.history.slice(0, 40),
    };
    window.localStorage.setItem(LS_PROGRESS_KEY, JSON.stringify(capped));
  } catch {
    // ignore quota errors
  }
}

export function appendHistoryEntry(
  prev: QueryHistoryEntry[],
  entry: Omit<QueryHistoryEntry, 'id' | 'timestamp'>
): QueryHistoryEntry[] {
  const trimmedSql = entry.sql.trim();
  if (!trimmedSql) return prev;
  const deduped = prev.filter((item) => item.sql.trim() !== trimmedSql);
  const nextItem: QueryHistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
  };
  return [nextItem, ...deduped].slice(0, 35);
}

export function updateExamState(
  prev: UserProgressState,
  attempt: ExamAttemptSummary
): UserProgressState {
  const isBetter =
    !prev.bestExam ||
    attempt.score > prev.bestExam.score ||
    (attempt.score === prev.bestExam.score &&
      attempt.durationSeconds < prev.bestExam.durationSeconds);

  return {
    ...prev,
    lastExam: attempt,
    bestExam: isBetter ? attempt : prev.bestExam,
  };
}

export function formatDurationShort(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

export function formatTeamProgressSummary(
  state: UserProgressState,
  tracks: TrackMeta[],
  scenarios: Scenario[]
): string {
  const name = state.nickname.trim() || 'Anggota Tim';
  const doneSet = new Set(state.completedScenarioIds);
  const totalCount = scenarios.length;
  const doneCount = scenarios.filter((s) => doneSet.has(s.id)).length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const trackStats = tracks.map((t) => {
    const items = scenarios.filter((s) => s.trackId === t.id);
    const done = items.filter((s) => doneSet.has(s.id)).length;
    return `${t.shortLabel}: ${done}/${items.length}`;
  });

  const examLine = state.lastExam
    ? `Skor Exam Terakhir: ${state.lastExam.score}/${state.lastExam.total} (${formatDurationShort(
        state.lastExam.durationSeconds
      )})`
    : 'Skor Exam Terakhir: Belum simulasi';

  const roomTag =
    state.roomCode && state.roomCode !== 'global'
      ? ` · Ruang #${state.roomCode}`
      : '';

  return [
    `[SQL Prep - rental_mobil] ${name}${roomTag}`,
    `Progres: ${doneCount}/${totalCount} soal selesai (${pct}%)`,
    `- ${trackStats.slice(0, 3).join(' | ')}`,
    `- ${trackStats.slice(3).join(' | ')}`,
    examLine,
  ].join('\n');
}

export function loadSavedTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem(LS_THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LS_THEME_KEY, theme);
}

