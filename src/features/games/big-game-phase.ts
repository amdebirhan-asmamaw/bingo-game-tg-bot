import type { BigGameCurrentSnapshot } from "./games.types";
import { serverClock } from "./live-state-engine";

export type BigGamePhase =
  | "none"
  | "beforeRegistrationOpens"
  | "registrationOpen"
  | "waitingToPlay"
  | "live"
  | "finishedReview"
  | "cancelled";

export function resolveBigGamePhase(
  snapshot: BigGameCurrentSnapshot | null | undefined,
  dismissedRoundSessionId?: string | null,
  nowMs = serverClock.getSyncedNow(),
): BigGamePhase {
  if (!snapshot || !snapshot.session) {
    return "none";
  }

  const { session, heldWaitingForLiveSlot, previousRound } = snapshot;

  // Show previous finished round summary for 60s unless user already dismissed it
  if (
    previousRound &&
    previousRound.sessionId &&
    previousRound.sessionId !== dismissedRoundSessionId &&
    previousRound.winnerResults.length > 0 &&
    session.status === "READY"
  ) {
    const finMs = previousRound.finishedAt ? new Date(previousRound.finishedAt).getTime() : 0;
    if (!finMs || nowMs - finMs < 60_000) {
      return "finishedReview";
    }
  }

  if (session.status === "CANCELLED") {
    return "cancelled";
  }

  if (session.status === "FINISHED" || session.status === "NO_WINNER") {
    return "finishedReview";
  }

  if (
    session.status === "PLAYING" ||
    session.status === "CHECKING" ||
    session.status === "WINNER_WINDOW"
  ) {
    return "live";
  }

  if (heldWaitingForLiveSlot) {
    return "waitingToPlay";
  }

  if (session.status === "READY" || session.status === "NEXT") {
    if (session.registrationOpensAt) {
      const opensMs = new Date(session.registrationOpensAt).getTime();
      if (Number.isFinite(opensMs) && opensMs > nowMs && session.registrationOpen !== true) {
        return "beforeRegistrationOpens";
      }
    }
    if (session.registrationOpen === false) {
      return "waitingToPlay";
    }
    return "registrationOpen";
  }

  return "none";
}
