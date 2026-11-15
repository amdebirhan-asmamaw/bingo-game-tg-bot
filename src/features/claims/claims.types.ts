export type BingoClaimStatus =
  | "PENDING"
  | "CHECKING"
  | "VALID"
  | "INVALID"
  | "FAILED"
  | "ALREADY_RESOLVED";

export interface CreateBingoClaimPayload {
  sessionId: string;
  gameCartelaId: string;
  claimAttemptId: string;
  clientTapAt?: string;
  claimSource?: "MANUAL" | "AUTO";
}

export interface BingoClaimResponse {
  claimAttemptId: string;
  status: BingoClaimStatus;
  message?: string;
  winnerCartelaId?: string;
  prizeAmount?: number;
}
