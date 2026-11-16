export type GameStatus =
  | "NEXT"
  | "READY"
  | "PLAYING"
  | "CHECKING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type GameCategory = "NORMAL" | "BONUS" | "BIG_GOTD" | "BIG_GAME" | "CHAIN_GAME";

export interface GameSession {
  id: string;
  gameNumber: number;
  roundNumber?: number;
  entryFee: number;
  prizePool: number;
  status: GameStatus;
  category: GameCategory;
  ruleType?: string;
  registeredCartelasCount: number;
  maxCartelasPerUser?: number;
  autoCallIntervalMs?: number;
  autoCallEnabled?: boolean;
  nextAutoCallAt?: string | null;
  winnerWindowEndsAt?: string | null;
  noWinnerGraceEndsAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OperationsCurrentResponse {
  liveGame: GameSession | null;
  checkingGame: GameSession | null;
  registrationOpenGame: GameSession | null;
  nextSlots: Array<{
    id: string;
    slotNumber: number;
    entryFee: number;
    estimatedStartTime?: string;
  }>;
  operationsState: "active" | "handoff" | "idle";
  operationsVersion: number;
}
