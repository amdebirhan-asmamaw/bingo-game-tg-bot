import type { BigGameCurrentState, GameSession } from "../games.types";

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

function resolvedRoundIndex(session: GameSession): number {
  return session.roundIndex ?? session.currentRound ?? 1;
}

function resolvedRoundCount(session: GameSession): number {
  return session.roundCount ?? 1;
}

export function isBigGameFinalRoundCard(
  session: GameSession | null | undefined,
): boolean {
  if (!session || (!session.isBigGame && session.category !== "BIG_GAME")) {
    return false;
  }
  return resolvedRoundIndex(session) >= resolvedRoundCount(session);
}

export function isBigGameFinalTerminalCard(
  session: GameSession | null | undefined,
): boolean {
  if (!isBigGameFinalRoundCard(session) || !session) return false;
  return session.status === "FINISHED" || session.status === "NO_WINNER";
}

/**
 * Mirrors Flutter `resolveBigGamePresentationSeed`:
 * When backend advances `/games/big-game/current` to Round N+1 (`READY`/`NEXT`) right as Round N finishes,
 * pin Round N (`previousRound`) as the presentation primary until explicitly dismissed so players can
 * inspect the Round N summary without losing access to Round N+1 registration (`nextRoundRegistration`).
 */
export function resolveBigGamePresentationSeed(
  operationalState: BigGameCurrentState | null | undefined,
  options: { isPreviousSummaryDismissed?: boolean } = {},
): BigGameCurrentState | null {
  if (!operationalState) return null;
  const { session, previousRound } = operationalState;

  if (
    session.status === "FINISHED" ||
    session.status === "NO_WINNER" ||
    session.status === "PLAYING" ||
    session.status === "CHECKING" ||
    session.status === "WINNER_WINDOW" ||
    session.status === "CANCELLED"
  ) {
    return operationalState;
  }

  if (options.isPreviousSummaryDismissed || !previousRound?.sessionId) {
    return operationalState;
  }

  const prevStatus = (previousRound.status ?? "").toUpperCase();
  if (prevStatus !== "FINISHED" && prevStatus !== "NO_WINNER") {
    return operationalState;
  }

  if (previousRound.roundIndex + 1 !== resolvedRoundIndex(session)) {
    return operationalState;
  }

  const nextAsSecondary: GameSession = {
    ...session,
    isBigGame: true,
  };

  const pinnedSession: GameSession = {
    ...session,
    id: previousRound.sessionId,
    status: prevStatus === "NO_WINNER" ? "NO_WINNER" : "FINISHED",
    playerStatus: "finished",
    roundIndex: previousRound.roundIndex,
    currentRound: previousRound.roundIndex,
    prizePool: previousRound.prizeAmount || session.prizePool,
    prizeAmount: previousRound.prizeAmount || session.prizeAmount,
    registrationOpen: false,
    scheduledStartAt: null,
    registrationOpensAt: null,
    nextRoundStartsAt: session.scheduledStartAt ?? session.nextRoundStartsAt ?? null,
    isBigGame: true,
  };

  return {
    ...operationalState,
    session: pinnedSession,
    nextRoundRegistration: operationalState.nextRoundRegistration ?? nextAsSecondary,
  };
}

/**
 * Mirrors Flutter `resolveRetainedBigGameCardAfterCurrentNull`:
 * Backend clears `/games/big-game/current` immediately upon final-round teardown.
 * Keep the last non-null final-round state visible on `/play/big-game` until the user dismisses it.
 */
export function resolveRetainedBigGameCardAfterCurrentNull(params: {
  previousState: BigGameCurrentState | null;
  alreadyRetained: BigGameCurrentState | null;
  isDismissed: (ids: { slotId: string; sessionId: string }) => boolean;
  nowIso?: string;
}): BigGameCurrentState | null {
  const candidate = params.alreadyRetained ?? params.previousState;
  if (!candidate || !isBigGameFinalRoundCard(candidate.session)) {
    return null;
  }
  const slotId = candidate.session.slotId ?? candidate.session.gameSlotId ?? "";
  const sessionId = candidate.session.id;
  if (!slotId || !sessionId) {
    return null;
  }
  if (params.isDismissed({ slotId, sessionId })) {
    return null;
  }

  if (
    candidate.session.status === "FINISHED" ||
    candidate.session.status === "NO_WINNER"
  ) {
    return candidate;
  }

  return {
    ...candidate,
    session: {
      ...candidate.session,
      status: "FINISHED",
      playerStatus: "finished",
      registrationOpen: false,
      finishedAt: candidate.session.finishedAt ?? params.nowIso ?? new Date().toISOString(),
    },
  };
}
