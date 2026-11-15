export interface CalledNumberPayload {
  number: number;
  letter: "B" | "I" | "N" | "G" | "O";
  order: number;
  autoCallEnabled?: boolean;
  nextAutoCallAt?: string;
  noWinnerGraceEndsAt?: string;
}

export interface GameStatusChangedPayload {
  sessionId: string;
  previousStatus: string;
  newStatus: string;
  reason?: string;
}

export interface OperationUpdatedPayload {
  sessionId?: string;
  operationsState?: string;
  operationsVersion?: number;
  nextAutoCallAt?: string | null;
}

export interface CartelasUpdatedPayload {
  sessionId: string;
  registeredCount: number;
  totalCartelas?: number;
  prizePool?: number;
}

export interface BingoClaimResolvedPayload {
  sessionId: string;
  cartelaId: string;
  claimId: string;
  status: "VALID" | "INVALID" | "ALREADY_RESOLVED";
  winnerName?: string;
  winnerPhone?: string;
  prizeAmount?: number;
  patternName?: string;
}

export interface WalletUpdatedPayload {
  userId: string;
  balance: number;
  bonusCartelas: number;
}
