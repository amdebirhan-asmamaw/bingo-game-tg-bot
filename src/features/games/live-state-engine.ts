/**
 * Live State Engine for Friends Bingo.
 *
 * Owns the called-ball sequence for one session (monotonic, gap-aware, merge-only
 * reconciliation), the "a claim is being checked" banner state, the server clock
 * offset, and a throttle for resume/reconnect resyncs.
 *
 * Game status is NOT kept here: it comes from the session query (server truth).
 */

export interface CalledBall {
  number: number;
  letter: string;
  order: number;
  calledAt?: string;
}

export interface CheckingClaim {
  gameCartelaId: string | null;
  cartelaNumber: number | null;
  isMine: boolean;
}

export interface LiveGameState {
  sessionId: string | null;
  highestOrder: number;
  calledBalls: CalledBall[];
  calledNumbersSet: ReadonlySet<number>;
  lastSyncAt: number;
  isSyncing: boolean;
  syncGapDetected: boolean;
  checking: CheckingClaim | null;
  /** Latest winner-window end announced over the socket (session query may lag). */
  winnerWindowEndsAt: string | null;
  /** Chain games: highest ball order when the last round ended (claims arm after it). */
  roundStartOrder: number | null;
  /** The round `roundStartOrder` belongs to (null when not tied to a round). */
  roundStartRound: number | null;
}

export type LiveGameAction =
  | { type: "RECONCILE_SNAPSHOT"; sessionId: string; balls: CalledBall[] }
  | { type: "ADD_CALLED_BALL"; sessionId: string; ball: CalledBall }
  | { type: "SET_SYNCING"; isSyncing: boolean }
  | { type: "CLAIM_CHECKING"; claim: CheckingClaim }
  | { type: "CLAIM_RESOLVED"; gameCartelaId: string | null }
  | { type: "WINNER_WINDOW"; endsAt: string | null }
  /** A chain round ended/started: record where `round` begins (first record per round wins). */
  | { type: "CHAIN_ROUND_BOUNDARY"; round?: number | null }
  /** Restore a round start known from elsewhere (reload): only when none is recorded for `round`. */
  | { type: "SEED_ROUND_START"; round: number; order: number }
  | { type: "RESET_ROUND" }
  | { type: "RESET_SESSION" };

const EMPTY_SET: ReadonlySet<number> = new Set();

export const initialLiveState: LiveGameState = {
  sessionId: null,
  highestOrder: 0,
  calledBalls: [],
  calledNumbersSet: EMPTY_SET,
  lastSyncAt: 0,
  isSyncing: false,
  syncGapDetected: false,
  checking: null,
  winnerWindowEndsAt: null,
  roundStartOrder: null,
  roundStartRound: null,
};

function withBalls(state: LiveGameState, balls: CalledBall[]): LiveGameState {
  const highestOrder = balls.reduce((max, b) => Math.max(max, b.order), 0);
  const contiguous = balls.length === highestOrder;
  return {
    ...state,
    calledBalls: balls,
    calledNumbersSet: new Set(balls.map((b) => b.number)),
    highestOrder,
    syncGapDetected: !contiguous,
  };
}

/**
 * Merge a server snapshot into local state. The snapshot is authoritative for every
 * order it covers; balls that arrived over the socket after the snapshot was taken
 * (order above the snapshot's max) are kept. An empty snapshot never erases balls —
 * a new round is signalled explicitly with RESET_ROUND.
 */
export function mergeCalledBalls(local: CalledBall[], snapshot: CalledBall[]): CalledBall[] {
  if (snapshot.length === 0) return local;
  const byOrder = new Map<number, CalledBall>();
  snapshot.forEach((b) => byOrder.set(b.order, b));
  const snapshotMax = snapshot.reduce((max, b) => Math.max(max, b.order), 0);
  const seenNumbers = new Set(snapshot.map((b) => b.number));
  local.forEach((b) => {
    if (b.order > snapshotMax && !byOrder.has(b.order) && !seenNumbers.has(b.number)) {
      byOrder.set(b.order, b);
      seenNumbers.add(b.number);
    }
  });
  return [...byOrder.values()].sort((a, b) => a.order - b.order);
}

export function liveGameReducer(state: LiveGameState, action: LiveGameAction): LiveGameState {
  switch (action.type) {
    case "RECONCILE_SNAPSHOT": {
      if (state.sessionId && state.sessionId !== action.sessionId) return state;
      const merged = mergeCalledBalls(state.calledBalls, action.balls);
      const next = merged === state.calledBalls ? state : withBalls(state, merged);
      return { ...next, sessionId: action.sessionId, lastSyncAt: Date.now(), isSyncing: false };
    }

    case "ADD_CALLED_BALL": {
      if (state.sessionId && state.sessionId !== action.sessionId) return state;
      const { ball } = action;
      if (ball.order <= 0) return state;
      // Duplicate draw (same order or same number): ignore.
      if (state.calledNumbersSet.has(ball.number) || state.calledBalls.some((b) => b.order === ball.order)) {
        return state;
      }
      const balls =
        ball.order > state.highestOrder
          ? [...state.calledBalls, ball]
          : [...state.calledBalls, ball].sort((a, b) => a.order - b.order);
      return { ...withBalls(state, balls), sessionId: action.sessionId };
    }

    case "SET_SYNCING":
      return state.isSyncing === action.isSyncing ? state : { ...state, isSyncing: action.isSyncing };

    case "CLAIM_CHECKING":
      return { ...state, checking: action.claim };

    case "CLAIM_RESOLVED":
      if (!state.checking) return state;
      if (action.gameCartelaId && state.checking.gameCartelaId && state.checking.gameCartelaId !== action.gameCartelaId) {
        return state;
      }
      return { ...state, checking: null };

    case "WINNER_WINDOW":
      return { ...state, winnerWindowEndsAt: action.endsAt, checking: null };

    case "CHAIN_ROUND_BOUNDARY": {
      const round = action.round ?? null;
      // round_finished then round_started both mark the same boundary: keep the first.
      if (round != null && state.roundStartRound === round) return state;
      return state.roundStartOrder === state.highestOrder && state.roundStartRound === round
        ? state
        : { ...state, roundStartOrder: state.highestOrder, roundStartRound: round };
    }

    case "SEED_ROUND_START":
      if (state.roundStartRound === action.round) return state;
      return { ...state, roundStartOrder: action.order, roundStartRound: action.round };

    case "RESET_ROUND":
      return {
        ...initialLiveState,
        sessionId: state.sessionId,
      };

    case "RESET_SESSION":
      return initialLiveState;

    default:
      return state;
  }
}

/**
 * Server clock: offset = serverNow - localNow. Jumps over 2s are applied at once
 * (device clock changed / first sync); smaller drifts are smoothed to avoid
 * countdowns visibly jittering (mobile `server_clock_service.dart` rule).
 */
class ServerClockManager {
  private offsetMs = 0;
  private initialized = false;
  private static readonly JUMP_THRESHOLD_MS = 2_000;
  private static readonly SMOOTHING = 0.25;

  public syncWithServer(serverTime: string | Date | number | null | undefined): void {
    if (serverTime == null) return;
    const serverMs = typeof serverTime === "number" ? serverTime : new Date(serverTime).getTime();
    if (!Number.isFinite(serverMs)) return;
    const sample = serverMs - Date.now();
    if (!this.initialized || Math.abs(sample - this.offsetMs) > ServerClockManager.JUMP_THRESHOLD_MS) {
      this.offsetMs = sample;
      this.initialized = true;
      return;
    }
    this.offsetMs += (sample - this.offsetMs) * ServerClockManager.SMOOTHING;
  }

  public getSyncedNow(): number {
    return Date.now() + this.offsetMs;
  }

  public getRemainingSeconds(targetTimeIso: string | Date): number {
    const targetMs = new Date(targetTimeIso).getTime();
    if (Number.isNaN(targetMs)) return 0;
    return Math.max(0, Math.ceil((targetMs - this.getSyncedNow()) / 1000));
  }

  public getOffsetMs(): number {
    return this.offsetMs;
  }

  public isReady(): boolean {
    return this.initialized;
  }
}

export const serverClock = new ServerClockManager();

/**
 * Throttled resume sync coordinator: prevents reconnect / visibility storms
 * from firing overlapping snapshot requests.
 */
export class LiveResumeSyncCoordinator {
  private isSyncInProgress = false;
  private lastSyncCompletedAt: number | null = null;
  private readonly throttleMs: number;

  constructor(throttleMs = 750) {
    this.throttleMs = throttleMs;
  }

  public tryAcquireLock(force = false): boolean {
    if (this.isSyncInProgress) return false;
    if (!force && this.lastSyncCompletedAt && Date.now() - this.lastSyncCompletedAt < this.throttleMs) {
      return false;
    }
    this.isSyncInProgress = true;
    return true;
  }

  public releaseLock(): void {
    this.isSyncInProgress = false;
    this.lastSyncCompletedAt = Date.now();
  }

  public reset(): void {
    this.isSyncInProgress = false;
    this.lastSyncCompletedAt = null;
  }
}
