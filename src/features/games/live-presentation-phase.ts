import type { GameSession } from "./games.types";

export type LivePresentationPhase =
  | "noActiveGame"
  | "registrationOpen"
  | "preparingGame"
  | "liveWaitingFirstBall"
  | "liveCalling"
  | "winnerWindow"
  | "interRoundPause"
  | "checking"
  | "review"
  | "cancelled"
  | "noPlayersJoined";

export interface ResolvePhaseParams {
  game: GameSession | null | undefined;
  calledNumbersCount: number;
  nowMs?: number;
  /** True when another live/checking round is actively blocking this READY round from starting. */
  blockingLiveGameExists?: boolean;
}

export function isChainRoundPauseActive(
  game: GameSession | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!game?.isChainGame || !game.roundPausedUntil) return false;
  const pausedUntilMs = new Date(game.roundPausedUntil).getTime();
  return Number.isFinite(pausedUntilMs) && nowMs < pausedUntilMs;
}

export function resolveLivePresentationPhase({
  game,
  calledNumbersCount,
  nowMs = Date.now(),
  blockingLiveGameExists = false,
}: ResolvePhaseParams): LivePresentationPhase {
  if (!game) {
    return "noActiveGame";
  }

  if (game.status === "WINNER_WINDOW") {
    return "winnerWindow";
  }

  if (game.status === "CHECKING") {
    return "checking";
  }

  if (game.status === "FINISHED" || game.status === "NO_WINNER") {
    return "review";
  }

  if (game.status === "CANCELLED") {
    return game.cancelledReason === "no_players" ? "noPlayersJoined" : "cancelled";
  }

  const effectiveBalls = Math.max(calledNumbersCount, game.calledNumbersCount ?? 0);

  if (game.status === "PLAYING") {
    if (isChainRoundPauseActive(game, nowMs)) {
      return "interRoundPause";
    }
    return effectiveBalls === 0 ? "liveWaitingFirstBall" : "liveCalling";
  }

  if (game.status === "READY") {
    if (effectiveBalls > 0) {
      return "liveCalling";
    }
    if (game.registrationOpen === false) {
      return "preparingGame";
    }
    if (blockingLiveGameExists) {
      return "registrationOpen";
    }
    if (game.scheduledStartAt) {
      const startMs = new Date(game.scheduledStartAt).getTime();
      if (Number.isFinite(startMs) && startMs <= nowMs && game.registrationOpen !== true) {
        return "preparingGame";
      }
    }
    return "registrationOpen";
  }

  if (game.status === "NEXT") {
    return "preparingGame";
  }

  return "noActiveGame";
}

export function secondsUntilIso(iso?: string | null, nowMs = Date.now()): number {
  if (!iso) return 0;
  const targetMs = new Date(iso).getTime();
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

export interface MissedRoundSplitParams {
  isDeepLinkedSession: boolean;
  game: GameSession | null | undefined;
  phase: LivePresentationPhase;
  myCartelasCount: number;
  myCartelasLoading?: boolean;
  nextRegistration: GameSession | null | undefined;
}

const LIVE_SPECTATOR_PHASES: ReadonlySet<LivePresentationPhase> = new Set([
  "liveWaitingFirstBall",
  "liveCalling",
  "checking",
  "winnerWindow",
]);

/**
 * Mirrors mobile `LiveUiMode.missedRoundRegistration`: when a live game is running
 * without any cartelas owned by the player and the next round is already READY for
 * registration, show a compact live preview above the next round's registration panel.
 */
export function shouldShowMissedRoundSplit({
  isDeepLinkedSession,
  game,
  phase,
  myCartelasCount,
  myCartelasLoading = false,
  nextRegistration,
}: MissedRoundSplitParams): boolean {
  if (isDeepLinkedSession || !game || !nextRegistration) return false;
  if (myCartelasLoading || myCartelasCount > 0) return false;
  if (nextRegistration.id === game.id || nextRegistration.status !== "READY") return false;
  return LIVE_SPECTATOR_PHASES.has(phase);
}
