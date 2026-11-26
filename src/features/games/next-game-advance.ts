import { isTerminalStatus, pickActiveSession } from "./games.mappers";
import type { GameSession, OperationsSnapshot } from "./games.types";

/** A cancelled game has nothing to review: move on quickly. */
export const CANCELLED_ADVANCE_SECONDS = 5;

/** The game players should move to once `current` is over (never `current` itself). */
export function resolveNextSession(
  current: GameSession,
  operations: OperationsSnapshot | undefined,
): GameSession | null {
  const reg = operations?.registrationOpenGame;
  if (reg && reg.id !== current.id && !isTerminalStatus(reg.status)) return reg;
  const pick = pickActiveSession(operations);
  if (pick && pick.id !== current.id && !isTerminalStatus(pick.status)) return pick;
  return null;
}

/**
 * When each session was first seen in a terminal state (server clock). The review
 * hold must never start from `updatedAt` or from when the screen mounted: both can
 * be minutes old, which made the post-game review skip straight to the next game.
 */
const terminalSeenAt = new Map<string, number>();

export function markTerminalSeen(sessionId: string, nowMs: number): number {
  const seen = terminalSeenAt.get(sessionId);
  if (seen != null) return seen;
  if (terminalSeenAt.size > 50) terminalSeenAt.clear();
  terminalSeenAt.set(sessionId, nowMs);
  return nowMs;
}

/** When the game ended: the server's `finishedAt`, else when this client first saw it end. */
export function resolveGameEndAnchorMs(
  session: Pick<GameSession, "finishedAt">,
  terminalSeenMs: number,
): number {
  const parsed = session.finishedAt ? new Date(session.finishedAt).getTime() : NaN;
  return Number.isFinite(parsed) ? parsed : terminalSeenMs;
}

/** Server-clock deadline after which the finished game gives way to the next one. */
export function resolveAdvanceDeadline(
  session: GameSession,
  displaySeconds: number,
  terminalSeenMs: number,
): string | null {
  if (!isTerminalStatus(session.status)) return null;
  const anchorMs = resolveGameEndAnchorMs(session, terminalSeenMs);
  const holdSeconds = session.status === "CANCELLED" ? CANCELLED_ADVANCE_SECONDS : displaySeconds;
  return new Date(anchorMs + holdSeconds * 1000).toISOString();
}
