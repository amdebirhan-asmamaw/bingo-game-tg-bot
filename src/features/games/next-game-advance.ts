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

/** Server-clock deadline after which the finished game gives way to the next one. */
export function resolveAdvanceDeadline(
  session: GameSession,
  displaySeconds: number,
  fallbackAnchorMs: number,
): string | null {
  if (!isTerminalStatus(session.status)) return null;
  const anchorIso = session.finishedAt ?? session.updatedAt ?? null;
  const parsed = anchorIso ? new Date(anchorIso).getTime() : NaN;
  const anchorMs = Number.isFinite(parsed) ? parsed : fallbackAnchorMs;
  const holdSeconds = session.status === "CANCELLED" ? CANCELLED_ADVANCE_SECONDS : displaySeconds;
  return new Date(anchorMs + holdSeconds * 1000).toISOString();
}
