/**
 * Live State Engine for Friends Bingo
 * Manages monotonic sequence verification for called numbers,
 * session ownership validation, EMA server clock synchronization,
 * zero-latching countdowns, and throttled resume reconciliation.
 */

export interface CalledBall {
  number: number;
  letter: string;
  order: number;
  calledAt?: string;
}

export interface WinnerWindowEntry {
  gameCartelaId: string;
  cartelaNumber: number;
  isMine?: boolean;
  matchedPattern?: string | null;
}

export interface BlockedCartelaInfo {
  gameCartelaId: string;
  cartelaNumber?: number;
  reason?: string | null;
  reasonCode?: string | null;
  activeNumberWhenBlocked?: number | null;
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
  checkingCartelaNumber: number | null;
  checkingClaimant: string | null;
  winnerWindowEndsAt: string | null;
  winnerWindowEntries: WinnerWindowEntry[];
  nextAutoCallAt: string | null;
  autoCallEnabled: boolean;
  noWinnerGraceEndsAt: string | null;
  roundPausedUntil: string | null;
  chainBingoArmedAfterNewBall: boolean;
  cancelledReason: string | null;
  blockedCartelas: Record<string, BlockedCartelaInfo>;
}

export type LiveGameAction =
  | { type: "INIT_SESSION"; sessionId: string; status: string; balls?: CalledBall[] }
  | { type: "RECONCILE_SNAPSHOT"; sessionId: string; status: string; balls: CalledBall[] }
  | {
      type: "ADD_CALLED_BALL";
      sessionId: string;
      ball: CalledBall;
      nextAutoCallAt?: string | null;
      autoCallEnabled?: boolean;
      noWinnerGraceEndsAt?: string | null;
    }
  | { type: "SET_SYNCING"; isSyncing: boolean }
  | {
      type: "SET_CHECKING";
      isChecking: boolean;
      claimant?: string | null;
      cartelaNumber?: number | null;
    }
  | {
      type: "START_WINNER_WINDOW";
      endsAt: string;
      entry?: WinnerWindowEntry;
    }
  | { type: "ADD_WINNER_WINDOW_ENTRY"; entry: WinnerWindowEntry }
  | {
      type: "PATCH_TIMING";
      nextAutoCallAt?: string | null;
      autoCallEnabled?: boolean;
      noWinnerGraceEndsAt?: string | null;
      roundPausedUntil?: string | null;
      winnerWindowEndsAt?: string | null;
    }
  | { type: "MARK_CARTELA_BLOCKED"; info: BlockedCartelaInfo }
  | { type: "CHAIN_ROUND_FINISHED"; pausedUntil?: string | null }
  | { type: "CHAIN_ROUND_STARTED" }
  | { type: "SET_CANCELLED"; reason?: string | null }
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
  checkingCartelaNumber: null,
  checkingClaimant: null,
  winnerWindowEndsAt: null,
  winnerWindowEntries: [],
  nextAutoCallAt: null,
  autoCallEnabled: true,
  noWinnerGraceEndsAt: null,
  roundPausedUntil: null,
  chainBingoArmedAfterNewBall: true,
  cancelledReason: null,
  blockedCartelas: {},
};

export function liveGameReducer(state: LiveGameState, action: LiveGameAction): LiveGameState {
  switch (action.type) {
    case "INIT_SESSION": {
      const balls = action.balls || [];
      const highest = balls.reduce((max, b) => Math.max(max, b.order), 0);
      return {
        ...initialLiveState,
        sessionId: action.sessionId,
        status: action.status,
        highestOrder: highest,
        calledBalls: balls,
        calledNumbersSet: new Set(balls.map((b) => b.number)),
        lastSyncAt: Date.now(),
      };
    }

    case "RECONCILE_SNAPSHOT": {
      if (state.sessionId && state.sessionId !== action.sessionId) {
        return state;
      }

      const sorted = [...action.balls].sort((a, b) => a.order - b.order);
      const highest = sorted.reduce((max, b) => Math.max(max, b.order), 0);
      const newBallArrived = highest > state.highestOrder;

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
        chainBingoArmedAfterNewBall: newBallArrived ? true : state.chainBingoArmedAfterNewBall,
      };
    }

    case "ADD_CALLED_BALL": {
      if (state.sessionId && state.sessionId !== action.sessionId) {
        return state;
      }

      const ball = action.ball;
      const timingPatch = {
        ...(action.nextAutoCallAt !== undefined ? { nextAutoCallAt: action.nextAutoCallAt } : {}),
        ...(action.autoCallEnabled !== undefined ? { autoCallEnabled: action.autoCallEnabled } : {}),
        ...(action.noWinnerGraceEndsAt !== undefined
          ? { noWinnerGraceEndsAt: action.noWinnerGraceEndsAt }
          : {}),
      };

      if (ball.order <= state.highestOrder || state.calledNumbersSet.has(ball.number)) {
        return Object.keys(timingPatch).length > 0 ? { ...state, ...timingPatch } : state;
      }

      const gapDetected = ball.order > state.highestOrder + 1;
      const updatedBalls = [...state.calledBalls, ball];
      const updatedSet = new Set(state.calledNumbersSet);
      updatedSet.add(ball.number);

      return {
        ...state,
        ...timingPatch,
        highestOrder: ball.order,
        calledBalls: updatedBalls,
        calledNumbersSet: updatedSet,
        syncGapDetected: gapDetected,
        chainBingoArmedAfterNewBall: true,
      };
    }

    case "SET_SYNCING":
      return { ...state, isSyncing: action.isSyncing };

    case "SET_CHECKING":
      return {
        ...state,
        isChecking: action.isChecking,
        checkingClaimant: action.claimant ?? null,
        checkingCartelaNumber: action.cartelaNumber ?? null,
        ...(action.isChecking ? { nextAutoCallAt: null } : {}),
      };

    case "START_WINNER_WINDOW": {
      const existing = state.winnerWindowEntries;
      const nextEntries =
        action.entry && !existing.some((e) => e.gameCartelaId === action.entry!.gameCartelaId)
          ? [...existing, action.entry]
          : existing;
      return {
        ...state,
        status: "WINNER_WINDOW",
        winnerWindowEndsAt: action.endsAt,
        winnerWindowEntries: nextEntries,
        isChecking: false,
        nextAutoCallAt: null,
      };
    }

    case "ADD_WINNER_WINDOW_ENTRY": {
      if (state.winnerWindowEntries.some((e) => e.gameCartelaId === action.entry.gameCartelaId)) {
        return state;
      }
      return {
        ...state,
        winnerWindowEntries: [...state.winnerWindowEntries, action.entry],
      };
    }

    case "PATCH_TIMING":
      return {
        ...state,
        ...(action.nextAutoCallAt !== undefined ? { nextAutoCallAt: action.nextAutoCallAt } : {}),
        ...(action.autoCallEnabled !== undefined ? { autoCallEnabled: action.autoCallEnabled } : {}),
        ...(action.noWinnerGraceEndsAt !== undefined
          ? { noWinnerGraceEndsAt: action.noWinnerGraceEndsAt }
          : {}),
        ...(action.roundPausedUntil !== undefined
          ? { roundPausedUntil: action.roundPausedUntil }
          : {}),
        ...(action.winnerWindowEndsAt !== undefined
          ? { winnerWindowEndsAt: action.winnerWindowEndsAt }
          : {}),
      };

    case "MARK_CARTELA_BLOCKED":
      return {
        ...state,
        blockedCartelas: {
          ...state.blockedCartelas,
          [action.info.gameCartelaId]: action.info,
        },
      };

    case "CHAIN_ROUND_FINISHED":
      return {
        ...state,
        isChecking: false,
        winnerWindowEndsAt: null,
        winnerWindowEntries: [],
        roundPausedUntil: action.pausedUntil ?? state.roundPausedUntil,
        chainBingoArmedAfterNewBall: false,
      };

    case "CHAIN_ROUND_STARTED":
      return {
        ...state,
        status: "PLAYING",
        roundPausedUntil: null,
        winnerWindowEndsAt: null,
        winnerWindowEntries: [],
        chainBingoArmedAfterNewBall: false,
      };

    case "SET_CANCELLED":
      return {
        ...state,
        status: "CANCELLED",
        cancelledReason: action.reason ?? null,
        isChecking: false,
        nextAutoCallAt: null,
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
 * Server Clock Synchronization with EMA smoothing & 2s snap threshold
 * (mirrors Flutter `ServerClockService`).
 * Syncs ONLY from authoritative `serverNow` (`GET /games/time-config`) or
 * `timestamp` (`GET /games/operations/current`) — never DB `updatedAt` fields.
 */
class ServerClockManager {
  private offsetMs = 0;
  private isInitialized = false;
  private readonly emaAlpha = 0.25;
  private readonly snapThresholdMs = 2_000;

  public syncWithServer(serverTimeIso: string | Date | number | null | undefined) {
    if (serverTimeIso == null) return;
    const serverMs =
      typeof serverTimeIso === "number" ? serverTimeIso : new Date(serverTimeIso).getTime();
    if (!Number.isFinite(serverMs)) return;

    const sampleOffset = serverMs - Date.now();
    if (!this.isInitialized || Math.abs(sampleOffset - this.offsetMs) >= this.snapThresholdMs) {
      this.offsetMs = sampleOffset;
      this.isInitialized = true;
    } else {
      this.offsetMs = Math.round(
        this.offsetMs * (1 - this.emaAlpha) + sampleOffset * this.emaAlpha,
      );
    }
  }

  public getSyncedNow(): number {
    return Date.now() + this.offsetMs;
  }

  public getRemainingSeconds(targetTimeIso: string | Date): number {
    const targetMs = new Date(targetTimeIso).getTime();
    if (!Number.isFinite(targetMs)) return 0;
    const remainingMs = targetMs - this.getSyncedNow();
    return Math.max(0, Math.ceil(remainingMs / 1000));
  }

  public getOffsetMs(): number {
    return this.offsetMs;
  }

  public isReady(): boolean {
    return this.isInitialized;
  }

  public reset(): void {
    this.offsetMs = 0;
    this.isInitialized = false;
  }
}

export const serverClock = new ServerClockManager();

/**
 * Zero-latching countdown helper (mirrors Flutter `CountdownTargetTracker`)
 * so jitter around `0s` never bounces a finished timer back up to `1s`.
 */
export class CountdownTargetTracker {
  private targetMs: number | null = null;
  private latchedZero = false;

  public readSeconds(targetIso: string | null | undefined, nowMs = serverClock.getSyncedNow()): number {
    if (!targetIso) {
      this.targetMs = null;
      this.latchedZero = false;
      return 0;
    }
    const parsed = new Date(targetIso).getTime();
    if (!Number.isFinite(parsed)) return 0;

    if (this.targetMs !== parsed) {
      this.targetMs = parsed;
      this.latchedZero = false;
    }

    if (this.latchedZero) return 0;

    const remaining = Math.max(0, Math.ceil((parsed - nowMs) / 1000));
    if (remaining <= 0) {
      this.latchedZero = true;
      return 0;
    }
    return remaining;
  }
}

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
