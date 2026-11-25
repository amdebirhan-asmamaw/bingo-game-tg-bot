const STORAGE_PREFIX = "fb_bg_summary_v1";
const MAX_ENTRIES_PER_USER = 40;
const ENTRY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface LedgerRecord {
  key: string;
  dismissedAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function bigGameSummaryEntryKey(slotId: string, sessionId: string): string {
  return `${slotId}:${sessionId}`;
}

function userLedgerStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}:${userId}`;
}

function readRecords(
  userId: string,
  storage: StorageLike | null = defaultStorage(),
  nowMs: number = Date.now(),
): LedgerRecord[] {
  if (!userId || !storage) return [];
  try {
    const raw = storage.getItem(userLedgerStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LedgerRecord =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as LedgerRecord).key === "string" &&
        typeof (item as LedgerRecord).dismissedAt === "number" &&
        nowMs - (item as LedgerRecord).dismissedAt <= ENTRY_TTL_MS,
    );
  } catch {
    return [];
  }
}

export function getDismissedBigGameSummaryKeys(
  userId: string | null | undefined,
  storage: StorageLike | null = defaultStorage(),
  nowMs: number = Date.now(),
): Set<string> {
  if (!userId) return new Set();
  return new Set(readRecords(userId, storage, nowMs).map((r) => r.key));
}

export function isBigGameSummaryDismissed(
  params: {
    userId: string | null | undefined;
    slotId: string | null | undefined;
    sessionId: string | null | undefined;
  },
  storage: StorageLike | null = defaultStorage(),
  nowMs: number = Date.now(),
): boolean {
  const { userId, slotId, sessionId } = params;
  if (!userId || !slotId || !sessionId) return false;
  const key = bigGameSummaryEntryKey(slotId, sessionId);
  return getDismissedBigGameSummaryKeys(userId, storage, nowMs).has(key);
}

export function markBigGameSummaryDismissed(
  params: {
    userId: string | null | undefined;
    slotId: string | null | undefined;
    sessionId: string | null | undefined;
  },
  storage: StorageLike | null = defaultStorage(),
  nowMs: number = Date.now(),
): Set<string> {
  const { userId, slotId, sessionId } = params;
  if (!userId || !slotId || !sessionId) return new Set();

  const key = bigGameSummaryEntryKey(slotId, sessionId);
  const existing = readRecords(userId, storage, nowMs).filter((r) => r.key !== key);
  const bounded = [...existing, { key, dismissedAt: nowMs }].slice(-MAX_ENTRIES_PER_USER);

  if (storage) {
    try {
      storage.setItem(userLedgerStorageKey(userId), JSON.stringify(bounded));
    } catch {
      // Ignore quota failures
    }
  }
  return new Set(bounded.map((r) => r.key));
}
