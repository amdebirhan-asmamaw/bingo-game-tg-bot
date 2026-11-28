/**
 * Type-guarded parsers for realtime payloads (FriendsBingo-backend/src/realtime).
 * Each returns `null` for a malformed payload so handlers can ignore it safely.
 */
import { mapCalledBallPayload, mapSession, toNumber } from "@/features/games/games.mappers";
import type { CalledBall } from "@/features/games/live-state-engine";
import type { GameSession } from "@/features/games/games.types";

type Raw = Record<string, unknown>;

function asRecord(value: unknown): Raw | null {
  // socket.io may deliver a single-element array when the server emits a list.
  const unwrapped = Array.isArray(value) && value.length === 1 ? value[0] : value;
  return unwrapped && typeof unwrapped === "object" && !Array.isArray(unwrapped)
    ? (unwrapped as Raw)
    : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Session id from any payload (`sessionId`, `gameSessionId`, or a session object's `id`). */
export function payloadSessionId(payload: unknown): string | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  return str(raw.sessionId) ?? str(raw.gameSessionId) ?? null;
}

export interface NumberCalledEvent {
  sessionId: string | null;
  ball: CalledBall;
  serverNow: string | null;
  nextAutoCallAt: string | null;
  noWinnerGraceEndsAt: string | null;
  noWinnerReason: string | null;
}

export function parseNumberCalled(payload: unknown): NumberCalledEvent | null {
  const raw = asRecord(payload);
  const ball = raw ? mapCalledBallPayload(raw) : null;
  if (!raw || !ball || ball.order <= 0) return null;
  return {
    sessionId: payloadSessionId(raw),
    ball,
    serverNow: str(raw.serverNow),
    nextAutoCallAt: str(raw.nextAutoCallAt),
    // Ball 75 opens the final claim grace; the next ball never comes.
    noWinnerGraceEndsAt: str(raw.noWinnerGraceEndsAt),
    noWinnerReason: str(raw.noWinnerReason),
  };
}

/** `game:status_changed` / `game:finished` carry a (player-safe) session or slot+session snapshot. */
export function parseSessionPayload(payload: unknown): GameSession | null {
  return mapSession(asRecord(payload));
}

export interface ClaimEvent {
  sessionId: string | null;
  userId: string | null;
  gameCartelaId: string | null;
  claimAttemptId: string | null;
  cartelaNumber: number | null;
  reasonCode: string | null;
  retryAllowed: boolean;
  winnerWindowEndsAt: string | null;
}

/** bingo_checking / bingo_invalid / bingo_claim_failed / winner_window_started|joined. */
export function parseClaimEvent(payload: unknown): ClaimEvent | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  return {
    sessionId: payloadSessionId(raw),
    userId: str(raw.userId),
    gameCartelaId: str(raw.gameCartelaId),
    claimAttemptId: str(raw.claimAttemptId),
    cartelaNumber: raw.cartelaNumber == null ? null : toNumber(raw.cartelaNumber),
    reasonCode: str(raw.reasonCode) ?? str(raw.failureCode) ?? str(raw.reason),
    retryAllowed: raw.retryAllowed === true,
    winnerWindowEndsAt: str(raw.winnerWindowEndsAt),
  };
}

export interface GameCancelledEvent {
  sessionId: string;
  reason: string | null;
}

export function parseGameCancelled(payload: unknown): GameCancelledEvent | null {
  const raw = asRecord(payload);
  const sessionId = payloadSessionId(raw);
  if (!raw || !sessionId) return null;
  return { sessionId, reason: str(raw.reason) ?? str(raw.cancelledReason) };
}

export interface PrizeUpdatedEvent {
  sessionId: string;
  prizeAmount: number | null;
  registeredCartelasCount: number | null;
}

export function parsePrizeUpdated(payload: unknown): PrizeUpdatedEvent | null {
  const raw = asRecord(payload);
  const sessionId = payloadSessionId(raw);
  if (!raw || !sessionId) return null;
  return {
    sessionId,
    prizeAmount: raw.prizeAmount == null ? null : toNumber(raw.prizeAmount),
    registeredCartelasCount:
      raw.registeredCartelasCount == null ? null : toNumber(raw.registeredCartelasCount),
  };
}

export interface ChainRoundWinnerEvent {
  cartelaId?: string;
  cartelaNumber: number;
  amount?: string | number;
  owner?: "ME" | "OTHER";
}

export interface ChainRoundEvent {
  sessionId: string;
  roundIndex: number | null;
  finishedRoundIndex: number | null;
  roundCount: number | null;
  roundPrizeAmount: number | null;
  gameRuleId: string | null;
  pausedUntil: string | null;
  winningNumber: number | null;
  winners: ChainRoundWinnerEvent[];
}

export function parseChainRound(payload: unknown): ChainRoundEvent | null {
  const raw = asRecord(payload);
  const sessionId = payloadSessionId(raw);
  if (!raw || !sessionId) return null;
  const roundIndex = raw.nextRoundIndex ?? raw.roundIndex ?? raw.finishedRoundIndex;
  const rawWinners = Array.isArray(raw.winners) ? (raw.winners as Raw[]) : [];
  const winners: ChainRoundWinnerEvent[] = rawWinners
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      // Backend sends `gameCartelaId`; older payloads used `cartelaId`.
      cartelaId: str(item.gameCartelaId) ?? str(item.cartelaId) ?? undefined,
      cartelaNumber: toNumber(item.cartelaNumber),
      amount:
        typeof item.amount === "string" || typeof item.amount === "number" ? item.amount : undefined,
      owner: item.owner === "ME" || item.owner === "OTHER" ? item.owner : undefined,
    }));

  return {
    sessionId,
    roundIndex: roundIndex == null ? null : toNumber(roundIndex),
    finishedRoundIndex: raw.finishedRoundIndex == null ? null : toNumber(raw.finishedRoundIndex),
    roundCount: raw.roundCount == null ? null : toNumber(raw.roundCount),
    // `chain:round_finished` carries the finished round's prize as `roundPrizeAmount`
    // and the upcoming one as `nextRoundPrizeAmount`; the session shows the upcoming one.
    roundPrizeAmount:
      (raw.nextRoundPrizeAmount ?? raw.roundPrizeAmount) == null
        ? null
        : toNumber(raw.nextRoundPrizeAmount ?? raw.roundPrizeAmount),
    gameRuleId: str(raw.gameRuleId),
    pausedUntil: str(raw.pausedUntil) ?? str(raw.roundPausedUntil),
    winningNumber: raw.winningNumber == null ? null : toNumber(raw.winningNumber),
    winners,
  };
}

export interface SessionCartelaChangeEvent {
  cartelaId: string;
  cartelaNumber: number;
  owner: "AVAILABLE" | "ME" | "OTHER" | "RESERVED_ME" | "RESERVED_OTHER";
  actorUserId?: string;
  expiresAt?: string;
}

export interface SessionCartelasUpdatedEvent {
  sessionId: string;
  slotId: string | null;
  prizeAmount: number | null;
  registeredCartelasCount: number | null;
  changes: SessionCartelaChangeEvent[];
}

export function parseSessionCartelasUpdated(payload: unknown): SessionCartelasUpdatedEvent | null {
  const raw = asRecord(payload);
  const sessionId = payloadSessionId(raw);
  if (!raw || !sessionId) return null;
  const rawChanges = Array.isArray(raw.changes) ? (raw.changes as Raw[]) : [];
  const changes: SessionCartelaChangeEvent[] = rawChanges
    .map((item): SessionCartelaChangeEvent | null => {
      if (!item || typeof item !== "object") return null;
      const cartelaId = str(item.cartelaId);
      const owner = str(item.owner);
      if (!cartelaId || !owner) return null;
      if (
        owner !== "AVAILABLE" &&
        owner !== "ME" &&
        owner !== "OTHER" &&
        owner !== "RESERVED_ME" &&
        owner !== "RESERVED_OTHER"
      ) {
        return null;
      }
      return {
        cartelaId,
        cartelaNumber: toNumber(item.cartelaNumber),
        owner,
        actorUserId: str(item.actorUserId) ?? undefined,
        expiresAt: str(item.expiresAt) ?? undefined,
      };
    })
    .filter((item): item is SessionCartelaChangeEvent => item !== null);

  return {
    sessionId,
    slotId: str(raw.slotId),
    prizeAmount: raw.prizeAmount == null ? null : toNumber(raw.prizeAmount),
    registeredCartelasCount:
      raw.registeredCartelasCount == null ? null : toNumber(raw.registeredCartelasCount),
    changes,
  };
}

export interface OperationUpdatedEvent {
  sessionId: string | null;
  reason: string | null;
  nextAutoCallAt: string | null;
  autoCallEnabled: boolean | null;
  serverNow: string | null;
}

export function parseOperationUpdated(payload: unknown): OperationUpdatedEvent | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  return {
    sessionId: payloadSessionId(raw),
    reason: str(raw.updatedReason),
    nextAutoCallAt: str(raw.nextAutoCallAt),
    autoCallEnabled: typeof raw.autoCallEnabled === "boolean" ? raw.autoCallEnabled : null,
    serverNow: str(raw.serverNow) ?? str(raw.timestamp),
  };
}

export function parseServerTimestamp(payload: unknown): string | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  return str(raw.serverNow) ?? str(raw.timestamp);
}
