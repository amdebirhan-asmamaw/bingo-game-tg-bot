/**
 * Per-session BINGO claim engine (port of mobile `live_called_numbers_controller.dart`).
 *
 * Invariants:
 * - One claim in flight per card; a fresh UUID `claimAttemptId` per attempt is the
 *   backend idempotency key and is persisted BEFORE the request, so a reload resumes it.
 * - A timeout / network error is never treated as a rejection: the outcome is
 *   re-checked by attempt id with backoff; a 404 means the server never got it,
 *   so the SAME attempt id is re-sent.
 * - Only `VALID` is a win. `PENDING` / `CHECKING` stay "checking".
 * - Socket results (`bingo_invalid`, `bingo_claim_failed`, `winner_window_*`) resolve
 *   the matching card by attempt id or card id.
 */
import { ApiError } from "@/lib/http/api-client";
import type { ClaimOutcome } from "@/features/games/games.mappers";
import { claimsApi } from "./claims.api";
import type { CardClaimPhase, CardClaimState } from "./claims.types";

export const RECHECK_BACKOFF_MS = [1_000, 2_000, 4_000, 8_000, 15_000] as const;
const MAX_RESENDS = 2;
const STORAGE_PREFIX = "fb_claim_attempt";

export const IDLE_CLAIM: CardClaimState = Object.freeze({
  phase: "idle",
  claimAttemptId: null,
  reasonCode: null,
  retryAllowed: false,
});

export type ClaimSnapshot = ReadonlyMap<string, CardClaimState>;

export interface ClaimResolution {
  gameCartelaId: string;
  phase: CardClaimPhase;
  reasonCode: string | null;
  source: "MANUAL" | "AUTO";
}

export interface ClaimTransport {
  submit: typeof claimsApi.claimBingo;
  status: typeof claimsApi.getClaimStatus;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }
}

function newAttemptId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC4122-ish v4 fallback (backend validates UUID format).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Transient = the server may not have answered; anything else is a definitive answer. */
function isTransientError(err: unknown): boolean {
  if (!(err instanceof ApiError)) return true; // network failure / abort (timeout)
  return err.status >= 500 || err.status === 408 || err.status === 429;
}

function phaseForOutcome(outcome: ClaimOutcome): CardClaimPhase {
  if (outcome.isWinner || outcome.status === "VALID") return "valid";
  switch (outcome.status) {
    case "INVALID":
    case "ALREADY_RESOLVED":
      return "invalid";
    case "FAILED":
      return "failed";
    default:
      return "checking";
  }
}

const SETTLED: ReadonlySet<CardClaimPhase> = new Set(["valid", "invalid"]);

export class ClaimStore {
  private states = new Map<string, CardClaimState>();
  private snapshot: ClaimSnapshot = new Map();
  private listeners = new Set<() => void>();
  private resolutionListeners = new Set<(r: ClaimResolution) => void>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private sources = new Map<string, "MANUAL" | "AUTO">();
  private disposed = false;

  constructor(
    readonly sessionId: string,
    private readonly transport: ClaimTransport = {
      submit: claimsApi.claimBingo,
      status: claimsApi.getClaimStatus,
    },
    private readonly storage: StorageLike | null = defaultStorage(),
  ) {}

  // ---- subscription (useSyncExternalStore) ----
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): ClaimSnapshot => this.snapshot;

  onResolved(listener: (r: ClaimResolution) => void): () => void {
    this.resolutionListeners.add(listener);
    return () => this.resolutionListeners.delete(listener);
  }

  get(gameCartelaId: string): CardClaimState {
    return this.states.get(gameCartelaId) ?? IDLE_CLAIM;
  }

  isBusy(gameCartelaId: string): boolean {
    const phase = this.get(gameCartelaId).phase;
    return phase === "submitting" || phase === "checking";
  }

  hasPendingClaim(): boolean {
    for (const s of this.states.values()) if (s.phase === "submitting" || s.phase === "checking") return true;
    return false;
  }

  // ---- commands ----

  /** Start a claim for a card. Returns false when one is already in flight or settled. */
  claim(gameCartelaId: string, source: "MANUAL" | "AUTO" = "MANUAL"): boolean {
    if (this.disposed) return false;
    const current = this.get(gameCartelaId);
    if (current.phase === "submitting" || current.phase === "checking" || SETTLED.has(current.phase)) {
      return false;
    }
    const claimAttemptId = newAttemptId();
    this.persist(gameCartelaId, claimAttemptId);
    this.sources.set(gameCartelaId, source);
    this.set(gameCartelaId, { phase: "submitting", claimAttemptId, reasonCode: null, retryAllowed: false });
    void this.send(gameCartelaId, claimAttemptId, 0);
    return true;
  }

  /** Re-attach to attempts persisted before a reload; call only when authenticated. */
  resumePersisted(): void {
    if (!this.storage || this.disposed) return;
    const prefix = `${STORAGE_PREFIX}:${this.sessionId}:`;
    const keys: string[] = [];
    for (let i = 0; i < this.storage.length; i += 1) {
      const key = this.storage.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    keys.forEach((key) => {
      const gameCartelaId = key.slice(prefix.length);
      const claimAttemptId = this.storage?.getItem(key);
      if (!gameCartelaId || !claimAttemptId || this.isBusy(gameCartelaId)) return;
      this.set(gameCartelaId, { phase: "checking", claimAttemptId, reasonCode: null, retryAllowed: false });
      this.scheduleRecheck(gameCartelaId, claimAttemptId, 0, 0);
    });
  }

  /** Pause background recheck polling cleanly (e.g. when user becomes unauthenticated). */
  pausePendingRechecks(): void {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
  }

  // ---- realtime inputs ----

  /** `game:bingo_invalid` for one of my cards. */
  applyInvalid(event: { gameCartelaId: string | null; claimAttemptId: string | null; reasonCode: string | null }): void {
    const id = this.match(event);
    if (id) this.settle(id, { phase: "invalid", reasonCode: event.reasonCode, retryAllowed: false });
  }

  /** `game:bingo_claim_failed`: infrastructure failure, may be retryable. */
  applyFailed(event: {
    gameCartelaId: string | null;
    claimAttemptId: string | null;
    reasonCode: string | null;
    retryAllowed: boolean;
  }): void {
    const id = this.match(event);
    if (id) this.settle(id, { phase: "failed", reasonCode: event.reasonCode, retryAllowed: event.retryAllowed });
  }

  /** `game:winner_window_started|joined` naming one of my cards. */
  applyWinner(event: { gameCartelaId: string | null; claimAttemptId: string | null }): void {
    const id = event.gameCartelaId ?? this.match(event);
    if (id) this.settle(id, { phase: "valid", reasonCode: null, retryAllowed: false });
  }

  /** Server says a card is BLOCKED/WINNER (e.g. from `/my-cartelas`): reflect it if we lost track. */
  syncCardStatus(gameCartelaId: string, status: string): void {
    const current = this.get(gameCartelaId);
    if (status === "WINNER" && current.phase !== "valid") {
      this.settle(gameCartelaId, { phase: "valid", reasonCode: null, retryAllowed: false }, false);
    } else if (status === "BLOCKED" && current.phase !== "invalid") {
      this.settle(gameCartelaId, { phase: "invalid", reasonCode: current.reasonCode, retryAllowed: false }, false);
    }
  }

  /** New chain round: every card may claim again; forget per-round outcomes. */
  resetRound(): void {
    if (this.disposed) return;
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    [...this.states.keys()].forEach((id) => this.unpersist(id));
    this.states.clear();
    this.sources.clear();
    this.snapshot = new Map();
    this.listeners.forEach((cb) => cb());
  }

  dispose(): void {
    this.disposed = true;
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.listeners.clear();
    this.resolutionListeners.clear();
  }

  // ---- internals ----

  private async send(gameCartelaId: string, claimAttemptId: string, resends: number): Promise<void> {
    try {
      const outcome = await this.transport.submit({
        sessionId: this.sessionId,
        gameCartelaId,
        claimAttemptId,
        clientTapAt: new Date().toISOString(),
        claimSource: this.sources.get(gameCartelaId) ?? "MANUAL",
      });
      this.applyOutcome(gameCartelaId, claimAttemptId, outcome, resends);
    } catch (err) {
      if (this.disposed || this.get(gameCartelaId).claimAttemptId !== claimAttemptId) return;
      if (isTransientError(err)) {
        this.set(gameCartelaId, { ...this.get(gameCartelaId), phase: "checking" });
        this.scheduleRecheck(gameCartelaId, claimAttemptId, 0, resends);
        return;
      }
      // Definitive rejection (e.g. game no longer accepts claims).
      this.settle(gameCartelaId, {
        phase: "failed",
        reasonCode: (err as ApiError).code ?? (err as ApiError).message ?? null,
        retryAllowed: true,
      });
    }
  }

  private applyOutcome(gameCartelaId: string, claimAttemptId: string, outcome: ClaimOutcome, resends: number): void {
    if (this.disposed || this.get(gameCartelaId).claimAttemptId !== claimAttemptId) return;
    const phase = phaseForOutcome(outcome);
    if (phase === "checking") {
      this.set(gameCartelaId, { ...this.get(gameCartelaId), phase: "checking" });
      this.scheduleRecheck(gameCartelaId, claimAttemptId, 0, resends);
      return;
    }
    this.settle(gameCartelaId, { phase, reasonCode: outcome.reasonCode, retryAllowed: outcome.retryAllowed });
  }

  private scheduleRecheck(gameCartelaId: string, claimAttemptId: string, attempt: number, resends: number): void {
    if (this.disposed) return;
    if (attempt >= RECHECK_BACKOFF_MS.length) {
      this.settle(gameCartelaId, { phase: "failed", reasonCode: "CLAIM_STATUS_UNKNOWN", retryAllowed: true });
      return;
    }
    this.clearTimer(gameCartelaId);
    const timer = setTimeout(() => {
      this.timers.delete(gameCartelaId);
      void this.recheck(gameCartelaId, claimAttemptId, attempt, resends);
    }, RECHECK_BACKOFF_MS[attempt]);
    this.timers.set(gameCartelaId, timer);
  }

  private async recheck(gameCartelaId: string, claimAttemptId: string, attempt: number, resends: number): Promise<void> {
    if (this.disposed || this.get(gameCartelaId).claimAttemptId !== claimAttemptId) return;
    if (SETTLED.has(this.get(gameCartelaId).phase)) return;
    try {
      const outcome = await this.transport.status(this.sessionId, claimAttemptId);
      const phase = phaseForOutcome(outcome);
      if (phase === "checking") {
        this.scheduleRecheck(gameCartelaId, claimAttemptId, attempt + 1, resends);
        return;
      }
      this.applyOutcome(gameCartelaId, claimAttemptId, outcome, resends);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        // Session expired / blocked: stop polling and leave persisted state for post-login resume.
        this.clearTimer(gameCartelaId);
        return;
      }
      if (err instanceof ApiError && err.status === 404) {
        // The server never received this attempt: re-send the same id (idempotent).
        if (resends < MAX_RESENDS) {
          void this.send(gameCartelaId, claimAttemptId, resends + 1);
        } else {
          this.settle(gameCartelaId, { phase: "failed", reasonCode: "CLAIM_NOT_RECEIVED", retryAllowed: true });
        }
        return;
      }
      this.scheduleRecheck(gameCartelaId, claimAttemptId, attempt + 1, resends);
    }
  }

  private match(event: { gameCartelaId: string | null; claimAttemptId: string | null }): string | null {
    if (event.claimAttemptId) {
      for (const [id, state] of this.states) if (state.claimAttemptId === event.claimAttemptId) return id;
    }
    if (event.gameCartelaId && this.states.has(event.gameCartelaId)) return event.gameCartelaId;
    return null;
  }

  private settle(
    gameCartelaId: string,
    next: { phase: CardClaimPhase; reasonCode: string | null; retryAllowed: boolean },
    notify = true,
  ): void {
    if (this.disposed) return;
    const current = this.get(gameCartelaId);
    if (SETTLED.has(current.phase) && current.phase === next.phase) return;
    this.clearTimer(gameCartelaId);
    this.unpersist(gameCartelaId);
    this.set(gameCartelaId, { ...next, claimAttemptId: current.claimAttemptId });
    if (notify) {
      const resolution: ClaimResolution = {
        gameCartelaId,
        phase: next.phase,
        reasonCode: next.reasonCode,
        source: this.sources.get(gameCartelaId) ?? "MANUAL",
      };
      this.resolutionListeners.forEach((cb) => cb(resolution));
    }
  }

  private set(gameCartelaId: string, state: CardClaimState): void {
    this.states.set(gameCartelaId, state);
    this.snapshot = new Map(this.states);
    this.listeners.forEach((cb) => cb());
  }

  private clearTimer(gameCartelaId: string): void {
    const t = this.timers.get(gameCartelaId);
    if (t) clearTimeout(t);
    this.timers.delete(gameCartelaId);
  }

  private storageKey(gameCartelaId: string): string {
    return `${STORAGE_PREFIX}:${this.sessionId}:${gameCartelaId}`;
  }

  private persist(gameCartelaId: string, claimAttemptId: string): void {
    try {
      this.storage?.setItem(this.storageKey(gameCartelaId), claimAttemptId);
    } catch {
      // storage full / blocked: the claim still works, just isn't resumable.
    }
  }

  private unpersist(gameCartelaId: string): void {
    try {
      this.storage?.removeItem(this.storageKey(gameCartelaId));
    } catch {
      // ignore
    }
  }
}

// ---- per-session registry: one store per session shared by every hook ----
const registry = new Map<string, ClaimStore>();

export function getClaimStore(sessionId: string): ClaimStore {
  let store = registry.get(sessionId);
  if (!store) {
    store = new ClaimStore(sessionId);
    registry.set(sessionId, store);
  }
  return store;
}

/** Drop stores for every session except `keepSessionId` (call when the arena moves on). */
export function releaseClaimStores(keepSessionId: string | null): void {
  registry.forEach((store, id) => {
    if (id !== keepSessionId) {
      store.dispose();
      registry.delete(id);
    }
  });
}
