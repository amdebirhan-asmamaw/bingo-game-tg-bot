export type { ClaimOutcome, ClaimOutcomeStatus as BingoClaimStatus } from "@/features/games/games.mappers";

export interface CreateBingoClaimPayload {
  sessionId: string;
  gameCartelaId: string;
  claimAttemptId: string;
  clientTapAt?: string;
  claimSource?: "MANUAL" | "AUTO";
}

/** Client-side lifecycle of one card's claim. */
export type CardClaimPhase = "idle" | "submitting" | "checking" | "valid" | "invalid" | "failed";

export interface CardClaimState {
  phase: CardClaimPhase;
  claimAttemptId: string | null;
  reasonCode: string | null;
  retryAllowed: boolean;
}
