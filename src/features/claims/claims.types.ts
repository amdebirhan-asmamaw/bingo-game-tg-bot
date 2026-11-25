import type { CompletedPatternProof } from "@/features/games/games.types";

export type BingoClaimStatus =
  | "PENDING"
  | "CHECKING"
  | "VALID"
  | "INVALID"
  | "FAILED"
  | "ALREADY_RESOLVED"
  | "UNKNOWN";

export interface CreateBingoClaimPayload {
  sessionId: string;
  gameCartelaId: string;
  claimAttemptId: string;
  clientTapAt?: string;
  claimSource?: "MANUAL" | "AUTO";
}

export interface BingoClaimResponse {
  claimId?: string;
  claimAttemptId: string;
  status: BingoClaimStatus;
  isWinner: boolean;
  message?: string;
  reason?: string | null;
  reasonCode?: string | null;
  failureCode?: string | null;
  retryAllowed?: boolean;
  gameStatus?: string | null;
  gameCartelaStatus?: string | null;
  winnerWindowEndsAt?: string | null;
  nextAutoCallAt?: string | null;
  completedPatterns?: CompletedPatternProof[];
  lastCalledNumber?: number | null;
  winnerCartelaId?: string;
  prizeAmount?: number;
}

export interface PersistedClaimAttempt {
  sessionId: string;
  gameCartelaId: string;
  claimAttemptId: string;
  claimSource: "MANUAL" | "AUTO";
  createdAt: number;
}
