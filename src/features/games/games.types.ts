export type GameStatus =
  | "NEXT"
  | "READY"
  | "PLAYING"
  | "CHECKING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type GameCategory = "STANDARD" | "BONUS" | "BIG_GAME" | "CHAIN_GAME" | string;

export interface GameRuleInfo {
  id: string;
  key: string;
  name: string;
  description?: string | null;
}

export interface ChainRoundWinner {
  id?: string;
  gameCartelaId?: string;
  cartelaNumber: number;
  amount: string | number;
  owner?: "ME" | "OTHER";
}

export interface ChainRoundResult {
  id?: string;
  roundIndex: number;
  gameRuleId?: string | null;
  gameRule?: { id?: string; key?: string; name?: string } | null;
  prizeAmount: string | number;
  paidAmount?: string | number;
  outcome: string;
  winningBallLetter?: string | null;
  winningBallNumber?: number | null;
  finalizedAt?: string | null;
  winners?: ChainRoundWinner[];
}

export interface GameSlotSummary {
  id: string;
  slotNumber?: number;
  staticCode?: string | null;
  name?: string;
  status?: string;
  category?: GameCategory;
  entryFee: number;
  fixedPrizeAmount?: number | null;
  roundCount?: number;
  currentRound?: number;
  operationMode?: "MANUAL" | "AUTO" | string;
  scheduledStartAt?: string | null;
  registrationOpen?: boolean;
  gameRule?: GameRuleInfo | null;
  latestSession?: GameSession | null;
}

export interface GameSession {
  id: string;
  gameSlotId?: string;
  playCode?: string | null;
  gameNumber?: number | string;
  roundNumber?: number;
  roundIndex?: number;
  roundCount?: number;
  currentRound?: number;
  roundPrizes?: Array<string | number> | null;
  roundGameRuleIds?: string[] | null;
  roundPrizeAmount?: number;
  roundPausedUntil?: string | null;
  nextRoundStartsAt?: string | null;
  roundResults?: ChainRoundResult[];
  status: GameStatus;
  category?: GameCategory;
  isBigGame?: boolean;
  isChainGame?: boolean;
  isBonus?: boolean;
  entryFee: number;
  prizePool: number;
  prizeAmount?: number;
  fixedPrizeAmount?: number | null;
  maxCartelasPerPlayer?: number;
  registeredCount?: number;
  registeredCartelasCount?: number;
  calledNumbersCount?: number;
  ruleType?: string;
  gameRule?: GameRuleInfo | null;
  gameSlot?: GameSlotSummary | null;
  registrationOpen?: boolean;
  registrationOpensAt?: string | null;
  scheduledStartAt?: string | null;
  winnerWindowStartedAt?: string | null;
  winnerWindowEndsAt?: string | null;
  noWinnerGraceEndsAt?: string | null;
  cancelledReason?: string | null;
  operationsState?: string;
  nextAutoCallAt?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface OperationsSnapshot {
  liveGame?: GameSession | null;
  checkingGame?: GameSession | null;
  registrationOpenGame?: GameSession | null;
  bigGame?: GameSession | null;
  nextSlots?: GameSlotSummary[];
  serverTime?: string;
}

export interface CalledNumberEntry {
  id?: string;
  number: number;
  letter: "B" | "I" | "N" | "G" | "O";
  order: number;
  callOrder?: number;
  calledAt?: string;
}

export interface SessionRegistrationState {
  sessionId: string;
  registeredCartelaIds?: string[];
  myCartelaIds?: string[];
  reservedCartelas?: Array<{
    cartelaId: string;
    cartelaNumber: number;
    owner: "RESERVED_ME" | "RESERVED_OTHER";
    expiresAt: string;
  }>;
  registeredCartelas?: Array<{
    cartelaId: string;
    cartelaNumber: number;
    owner: "ME" | "OTHER";
    status: string;
    paymentSource?: string | null;
  }>;
}

export interface CartelaReservationResult {
  id: string;
  cartelaId: string;
  cartelaNumber?: number;
  expiresAt: string;
  status: string;
}

export interface BigGameSlotItem {
  slot: GameSlotSummary;
  session?: GameSession | null;
  myTicketCount?: number;
}
