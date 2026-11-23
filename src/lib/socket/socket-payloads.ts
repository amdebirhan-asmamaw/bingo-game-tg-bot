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
    reasonCode: str(raw.reasonCode) ?? str(raw.reason),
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

export interface ChainRoundEvent {
  sessionId: string;
  roundIndex: number | null;
  pausedUntil: string | null;
}

export function parseChainRound(payload: unknown): ChainRoundEvent | null {
  const raw = asRecord(payload);
  const sessionId = payloadSessionId(raw);
  if (!raw || !sessionId) return null;
  const roundIndex = raw.nextRoundIndex ?? raw.roundIndex ?? raw.finishedRoundIndex;
  return {
    sessionId,
    roundIndex: roundIndex == null ? null : toNumber(roundIndex),
    pausedUntil: str(raw.pausedUntil),
  };
}

export interface OperationUpdatedEvent {
  sessionId: string | null;
  reason: string | null;
  nextAutoCallAt: string | null;
  autoCallEnabled: boolean | null;
}

export function parseOperationUpdated(payload: unknown): OperationUpdatedEvent | null {
  const raw = asRecord(payload);
  if (!raw) return null;
  return {
    sessionId: payloadSessionId(raw),
    reason: str(raw.updatedReason),
    nextAutoCallAt: str(raw.nextAutoCallAt),
    autoCallEnabled: typeof raw.autoCallEnabled === "boolean" ? raw.autoCallEnabled : null,
  };
}
