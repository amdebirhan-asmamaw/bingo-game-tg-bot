/**
 * Live State Engine for Friends Bingo
 * Manages monotonic sequence verification for called numbers,
 * session ownership validation, server clock offset synchronization,
 * and throttled background-to-foreground resume reconciliation.
 */

export interface CalledBall {
  number: number;
  letter: string;
  order: number;
  calledAt?: string;
}

export interface LiveGameState {
  sessionId: string | null;
  status: string;
  highestOrder: number;
  calledBalls: CalledBall[];
  calledNumbersSet: Set<number>;
  lastSyncAt: number;
  isSyncing: boolean;
  syncGapDetected: boolean;
  isChecking: boolean;
  checkingClaimant: string | null;
  winnerWindowEndsAt: string | null;
}

export type LiveGameAction =
  | { type: "INIT_SESSION"; sessionId: string; status: string; balls?: CalledBall[] }
  | { type: "RECONCILE_SNAPSHOT"; sessionId: string; status: string; balls: CalledBall[] }
  | { type: "ADD_CALLED_BALL"; sessionId: string; ball: CalledBall }
  | { type: "SET_SYNCING"; isSyncing: boolean }
  | { type: "SET_CHECKING"; isChecking: boolean; claimant?: string | null }
  | { type: "START_WINNER_WINDOW"; endsAt: string }
  | { type: "SET_STATUS"; status: string }
  | { type: "RESET_SESSION" };

export const initialLiveState: LiveGameState = {
  sessionId: null,
  status: "DISCONNECTED",
  highestOrder: 0,
  calledBalls: [],
  calledNumbersSet: new Set(),
  lastSyncAt: 0,
  isSyncing: false,
  syncGapDetected: false,
  isChecking: false,
  checkingClaimant: null,
  winnerWindowEndsAt: null,
};

export function liveGameReducer(state: LiveGameState, action: LiveGameAction): LiveGameState {
  switch (action.type) {
    case "INIT_SESSION": {
      const balls = action.balls || [];
      const highest = balls.reduce((max, b) => Math.max(max, b.order), 0);
      return {
        ...state,
        sessionId: action.sessionId,
        status: action.status,
        highestOrder: highest,
        calledBalls: balls,
        calledNumbersSet: new Set(balls.map((b) => b.number)),
        lastSyncAt: Date.now(),
        isSyncing: false,
        syncGapDetected: false,
        isChecking: false,
        checkingClaimant: null,
        winnerWindowEndsAt: null,
      };
    }

    case "RECONCILE_SNAPSHOT": {
      // Guard: only accept snapshot for active session
      if (state.sessionId && state.sessionId !== action.sessionId) {
        return state;
      }

      // Sort monotonically by order
      const sorted = [...action.balls].sort((a, b) => a.order - b.order);
      const highest = sorted.reduce((max, b) => Math.max(max, b.order), 0);

      return {
        ...state,
        sessionId: action.sessionId,
        status: action.status,
        highestOrder: highest,
        calledBalls: sorted,
        calledNumbersSet: new Set(sorted.map((b) => b.number)),
        lastSyncAt: Date.now(),
        isSyncing: false,
        syncGapDetected: false,
      };
    }

    case "ADD_CALLED_BALL": {
      // Session ownership guard
      if (state.sessionId && state.sessionId !== action.sessionId) {
        return state;
      }

      const ball = action.ball;

      // Duplicate or outdated order: ignore
      if (ball.order <= state.highestOrder || state.calledNumbersSet.has(ball.number)) {
        return state;
      }

      // Sequence gap detected: missed intermediate balls!
      const gapDetected = ball.order > state.highestOrder + 1;

      const updatedBalls = [...state.calledBalls, ball];
      const updatedSet = new Set(state.calledNumbersSet);
      updatedSet.add(ball.number);

      return {
        ...state,
        highestOrder: ball.order,
        calledBalls: updatedBalls,
        calledNumbersSet: updatedSet,
        syncGapDetected: gapDetected,
      };
    }

    case "SET_SYNCING":
      return { ...state, isSyncing: action.isSyncing };

    case "SET_CHECKING":
      return {
        ...state,
        isChecking: action.isChecking,
        checkingClaimant: action.claimant ?? null,
      };

    case "START_WINNER_WINDOW":
      return {
        ...state,
        winnerWindowEndsAt: action.endsAt,
        isChecking: false,
      };

    case "SET_STATUS":
      return {
        ...state,
        status: action.status,
      };

    case "RESET_SESSION":
      return initialLiveState;

    default:
      return state;
  }
}

/**
 * Server Clock Synchronization
 * Tracks time offset (serverTime - localTime) to eliminate device clock tampering and drift.
 */
class ServerClockManager {
  private offsetMs: number = 0;
  private isInitialized: boolean = false;

  public syncWithServer(serverTimeIso: string | Date | number) {
    const serverMs = typeof serverTimeIso === "number" ? serverTimeIso : new Date(serverTimeIso).getTime();
    if (!Number.isNaN(serverMs)) {
      this.offsetMs = serverMs - Date.now();
      this.isInitialized = true;
    }
  }

  public getSyncedNow(): number {
    return Date.now() + this.offsetMs;
  }

  public getRemainingSeconds(targetTimeIso: string | Date): number {
    const targetMs = new Date(targetTimeIso).getTime();
    if (Number.isNaN(targetMs)) return 0;
    const remainingMs = targetMs - this.getSyncedNow();
    return Math.max(0, Math.floor(remainingMs / 1000));
  }

  public getOffsetMs(): number {
    return this.offsetMs;
  }

  public isReady(): boolean {
    return this.isInitialized;
  }
}

export const serverClock = new ServerClockManager();

/**
 * Throttled Resume Sync Coordinator
 * Prevents thundering-herd reconnect storms when toggling between apps or tabs.
 */
export class LiveResumeSyncCoordinator {
  private isSyncInProgress = false;
  private lastSyncCompletedAt: number | null = null;
  private readonly throttleMs: number;

  constructor(throttleMs = 750) {
    this.throttleMs = throttleMs;
  }

  public tryAcquireLock(): boolean {
    if (this.isSyncInProgress) return false;
    if (this.lastSyncCompletedAt && Date.now() - this.lastSyncCompletedAt < this.throttleMs) {
      return false;
    }
    this.isSyncInProgress = true;
    return true;
  }

  public releaseLock() {
    this.isSyncInProgress = false;
    this.lastSyncCompletedAt = Date.now();
  }

  public reset() {
    this.isSyncInProgress = false;
    this.lastSyncCompletedAt = null;
  }
}
