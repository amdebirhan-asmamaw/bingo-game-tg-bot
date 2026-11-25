export type GameStatus =
  | "NEXT"
  | "READY"
  | "PLAYING"
  | "CHECKING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type GameCategory =
  | "NORMAL"
  | "BONUS"
  | "BIG_GOTD"
  | "BIG_GAME"
  | "CHAIN_GAME"
  | string;

export interface GameRuleInfo {
  id: string;
  key: string;
  name: string;
  description?: string | null;
  isAutomatic?: boolean;
}

export interface CompletedPatternProof {
  key?: string;
  name?: string;
  cellIndexes: number[];
}

export interface SessionWinnerResult {
  gameCartelaId: string;
  cartelaId?: string;
  cartelaNumber: number;
  winnerName: string;
  isMine: boolean;
  phoneNumber?: string | null;
  amount: number;
  matrix?: number[][];
  completedPatterns: CompletedPatternProof[];
  winningIndices: number[];
  winningBallCellIndex?: number | null;
  lastCalledNumber?: number | null;
  lastCalledLetter?: string | null;
}

export interface ChainRoundWinner {
  id?: string;
  gameCartelaId?: string;
  cartelaNumber: number;
  amount: string | number;
  isMine?: boolean;
  phoneNumber?: string | null;
}

export interface ChainRoundResult {
  id?: string;
  roundIndex: number;
  gameRuleId?: string | null;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  gameRule?: { id?: string; key?: string; name?: string } | null;
  prizeAmount: number;
  paidAmount?: number;
  state: string;
  outcome?: string;
  winningBallLetter?: string | null;
  winningBallNumber?: number | null;
  finalizedAt?: string | null;
  winners?: ChainRoundWinner[];
}

export interface ChainRoundsResponse {
  sessionId: string;
  roundCount: number;
  currentRound: number;
  roundPausedUntil?: string | null;
  totalPrizeAmount: number;
  currentRoundPrizeAmount: number;
  rounds: ChainRoundResult[];
}

export interface RoundWinnerHistoryItem {
  roundIndex: number;
  sessionId?: string;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  prizeAmount: number;
  state?: string;
  finalizedAt?: string | null;
  winners: SessionWinnerResult[];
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
  registrationOpensAt?: string | null;
  registrationOpen?: boolean;
  gameRule?: GameRuleInfo | null;
  latestSession?: GameSession | null;
}

export interface GameSession {
  id: string;
  gameSlotId?: string;
  slotId?: string;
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
  isBigGotd?: boolean;
  isAutomaticRule?: boolean;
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
  autoCallEnabled?: boolean;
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
  bigGameLiveElsewhere?: GameSession | null;
  bigGameNextRegistration?: GameSession | null;
  nextSlots?: GameSlotSummary[];
  operationsState?: string;
  operationsVersion?: number;
  serverTime?: string;
}

export interface BigGameCurrentSnapshot {
  session: GameSession;
  slot: GameSlotSummary;
  heldWaitingForLiveSlot: boolean;
  blockingLiveGame?: GameSession | null;
  previousRound?: {
    sessionId: string;
    roundNumber?: number;
    playCode?: string | null;
    finishedAt?: string | null;
    prizeAmount: number;
    winnerResults: SessionWinnerResult[];
  } | null;
  finishedRounds: RoundWinnerHistoryItem[];
  nextRoundRegistration?: GameSession | null;
  bigGameTicketBalance?: number;
}

export interface GameTimingConfig {
  cartelaHoldSeconds: number;
  bulkSelectionHoldSeconds: number;
  winnerWindowSeconds: number;
  finishedResultDisplaySeconds: number;
  winningPatternDisplaySeconds: number;
  preparingDisplayMaxSeconds: number;
  missedNumberAnimationMs: number;
  missedNumberStaggerMaxBalls: number;
  refetchDebounceMs: number;
  serverNow?: string;
}

export interface AppDisplayConfig {
  bigGamePromotionCardEnabled: boolean;
  winnerPhoneDisplayMode?: "HIDDEN" | "MASKED" | "FULL" | string;
}

export interface CalledNumberEntry {
  id?: string;
  number: number;
  letter: "B" | "I" | "N" | "G" | "O";
  order: number;
  callOrder?: number;
  calledAt?: string;
}

export interface RegistrationCartelaSummaryItem {
  cartelaId: string;
  cartelaNumber: number;
  owner: "ME" | "OTHER" | "RESERVED_ME" | "RESERVED_OTHER";
  expiresAt?: string | null;
  status?: string;
  paymentSource?: string | null;
}

export interface SessionRegistrationState {
  sessionId: string;
  registeredCartelaIds: string[];
  myCartelaIds: string[];
  registeredCartelasSummary: RegistrationCartelaSummaryItem[];
  reservedCartelasSummary: RegistrationCartelaSummaryItem[];
  maxCartelasPerPlayer?: number;
  remainingFreeCartelas?: number | null;
  registeredCartelasCount?: number;
  reservedCartelasCount?: number;
}

export interface CartelaReservationResult {
  id: string;
  cartelaId: string;
  cartelaNumber?: number;
  expiresAt: string;
  status: string;
}

export interface BulkReservationResult {
  reservations: CartelaReservationResult[];
  failures?: Array<{ cartelaId?: string; cartelaNumber?: number; reason?: string }>;
}

export interface BigGameSlotItem {
  slot: GameSlotSummary;
  session?: GameSession | null;
  myTicketCount?: number;
}
