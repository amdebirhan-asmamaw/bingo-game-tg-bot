const LEDGER_PREFIX = "fb_big_game_dismissed_v1:";

export const bigGameSummaryLedger = {
  getDismissedSessionId(userId: string | null | undefined): string | null {
    if (!userId || typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(`${LEDGER_PREFIX}${userId}`);
    } catch {
      return null;
    }
  },
  dismiss(userId: string | null | undefined, sessionId: string): void {
    if (!userId || !sessionId || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(`${LEDGER_PREFIX}${userId}`, sessionId);
    } catch {
      // Ignore storage quota errors
    }
  },
};
