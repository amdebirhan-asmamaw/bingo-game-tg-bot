import type { CartelaStatus } from "@/features/cartelas/cartelas.types";
import type { GameStatus } from "@/features/games/games.types";
import type { CardClaimPhase, CardClaimState } from "./claims.types";

export interface ClaimEligibilityInput {
  gameStatus: GameStatus | null | undefined;
  cardStatus: CartelaStatus;
  claimPhase: CardClaimPhase;
  calledCount: number;
  /** Server-clock now; used for the winner-window deadline. */
  nowMs: number;
  winnerWindowEndsAt?: string | null;
  isChainPause: boolean;
  /** Chain round 2+: false until a new ball is drawn in the current round. Defaults to true. */
  roundArmed?: boolean;
}

export type ClaimBlocker =
  | "notLive"
  | "noBallsYet"
  | "chainPause"
  | "awaitingRoundBall"
  | "windowClosed"
  | "cardBlocked"
  | "cardWinner"
  | "cardCancelled"
  | "claimInFlight"
  | null;

/**
 * Whether the BINGO button may submit for a card. The server re-validates every
 * claim; this only prevents claims that cannot succeed (and would block the card).
 */
export function getClaimBlocker(input: ClaimEligibilityInput): ClaimBlocker {
  if (input.cardStatus === "BLOCKED" || input.claimPhase === "invalid") return "cardBlocked";
  if (input.cardStatus === "WINNER" || input.claimPhase === "valid") return "cardWinner";
  if (input.cardStatus === "CANCELLED") return "cardCancelled";
  if (input.claimPhase === "submitting" || input.claimPhase === "checking") return "claimInFlight";
  if (input.gameStatus !== "PLAYING" && input.gameStatus !== "WINNER_WINDOW") return "notLive";
  if (input.isChainPause) return "chainPause";
  if (input.roundArmed === false) return "awaitingRoundBall";
  if (input.calledCount <= 0) return "noBallsYet";
  if (input.gameStatus === "WINNER_WINDOW" && input.winnerWindowEndsAt) {
    const endsAt = new Date(input.winnerWindowEndsAt).getTime();
    if (Number.isFinite(endsAt) && input.nowMs >= endsAt) return "windowClosed";
  }
  return null;
}

/** Auto-Bingo may (re)submit a card: never tried, or failed in a way the server says can be retried. */
export function canAutoClaim(claim: Pick<CardClaimState, "phase" | "retryAllowed">): boolean {
  return claim.phase === "idle" || (claim.phase === "failed" && claim.retryAllowed);
}

/** Expected Auto-Bingo refusal (feature off for this account): stay quiet, like mobile. */
export function isQuietAutoBingoFailure(reasonCode: string | null | undefined): boolean {
  return reasonCode === "AUTO_BINGO_NOT_ALLOWED";
}

export function canClaim(input: ClaimEligibilityInput): boolean {
  return getClaimBlocker(input) === null;
}
