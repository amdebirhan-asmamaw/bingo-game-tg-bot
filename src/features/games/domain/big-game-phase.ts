import type { GameSession } from "../games.types";

export type BigGamePhase =
  | "none"
  | "beforeRegistrationOpens"
  | "registrationOpen"
  | "waitingToPlay"
  | "live"
  | "finishedReview"
  | "cancelled";

/**
 * Mirrors backend `canRegisterForBigGameWindow`: open when registration has
 * started and play start is still in the future (or open-ended / null start
 * while previous round is live, or stranded recovery).
 */
export function isBigGameRegistrationWindowOpen(
  session: Pick<
    GameSession,
    "status" | "isBigGame" | "category" | "registrationOpensAt" | "scheduledStartAt" | "registrationOpen"
  >,
  nowMs: number,
): boolean {
  const isBig = session.isBigGame || session.category === "BIG_GAME";
  if (!isBig) return false;
  if (session.status !== "READY" && session.status !== "NEXT") return false;

  const regOpensAtMs = session.registrationOpensAt
    ? new Date(session.registrationOpensAt).getTime()
    : NaN;
  if (Number.isFinite(regOpensAtMs) && nowMs < regOpensAtMs) {
    return false;
  }

  const scheduledStartMs = session.scheduledStartAt
    ? new Date(session.scheduledStartAt).getTime()
    : NaN;

  if (!Number.isFinite(scheduledStartMs)) {
    return Number.isFinite(regOpensAtMs) || Boolean(session.registrationOpen);
  }

  return nowMs < scheduledStartMs;
}

/**
 * Pure state machine resolving Big Game phase from session and current server time.
 * Mirrors Flutter mobile `resolveBigGamePhase`.
 */
export function resolveBigGamePhase(
  session:
    | (Pick<
        GameSession,
        "status" | "isBigGame" | "category" | "registrationOpensAt" | "scheduledStartAt" | "registrationOpen"
      > & { heldWaitingForLiveSlot?: boolean })
    | null
    | undefined,
  nowMs: number,
): BigGamePhase {
  if (!session) return "none";

  switch (session.status) {
    case "CANCELLED":
      return "cancelled";
    case "FINISHED":
    case "NO_WINNER":
      return "finishedReview";
    case "PLAYING":
    case "CHECKING":
    case "WINNER_WINDOW":
      return "live";
    case "NEXT":
    case "READY":
      break;
    default:
      return "none";
  }

  if (session.heldWaitingForLiveSlot) {
    return "waitingToPlay";
  }

  const regOpensAtMs = session.registrationOpensAt
    ? new Date(session.registrationOpensAt).getTime()
    : NaN;
  const scheduledStartMs = session.scheduledStartAt
    ? new Date(session.scheduledStartAt).getTime()
    : NaN;

  if (Number.isFinite(regOpensAtMs) && nowMs < regOpensAtMs) {
    return "beforeRegistrationOpens";
  }

  if (
    isBigGameRegistrationWindowOpen(session, nowMs) ||
    Boolean(session.registrationOpen)
  ) {
    return "registrationOpen";
  }

  if (Number.isFinite(scheduledStartMs) && nowMs >= scheduledStartMs) {
    return "waitingToPlay";
  }

  return "waitingToPlay";
}

/**
 * Formats countdown to target ISO string, matching mobile `formatBigGameCountdown`.
 */
export function formatBigGameCountdown(
  targetIso: string | null | undefined,
  nowMs: number,
  options: { compact?: boolean } = {},
): string {
  if (!targetIso) return "0 sec";
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    return "0 sec";
  }

  const diffSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  if (diffSec === 0) return "0 sec";

  if (options.compact) {
    const m = Math.floor(diffSec / 60);
    const s = diffSec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  if (diffSec < 60) {
    return `${diffSec} sec`;
  }

  const minutes = Math.floor(diffSec / 60);
  const remainingSeconds = diffSec % 60;

  if (minutes < 60) {
    return remainingSeconds > 0
      ? `${minutes} min ${remainingSeconds} sec`
      : `${minutes} min`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes > 0
    ? `${hours} hr ${remainingMinutes} min`
    : `${hours} hr`;
}
