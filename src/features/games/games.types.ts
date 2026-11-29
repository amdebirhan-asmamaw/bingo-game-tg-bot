/**
 * Domain types for the game flow. Built from wire DTOs by `games.mappers.ts`;
 * UI code must never read raw backend JSON.
 */

export type GameStatus =
  | "NEXT"
  | "READY"
  | "PLAYING"
  | "CHECKING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type GameCategory = "NORMAL" | "BONUS" | "BIG_GOTD" | "BIG_GAME" | "CHAIN_GAME" | string;

export type PlayerStatus =
  | "registrationOpen"
  | "playing"
  | "winnerWindow"
  | "checking"
  | "finished"
  | "cancelled";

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
  /** Backend `serializeChainRoundResults` sends the rule flat. */
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  prizeAmount: string | number;
  paidAmount?: string | number;
  outcome: string;
  /** Plan state from `GET /games/sessions/:id/chain-rounds`: `CURRENT`, `UPCOMING`, or decided outcome. */
  state?: string;
  isDecided?: boolean;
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

export interface WinnerPayout {
  cartelaId: string;
  cartelaNumber: number;
  amount: number;
  owner?: "ME" | "OTHER";
}

/** One played round. `id` is always the GameSession id. */
export interface GameSession {
  id: string;
  slotId: string | null;
  /** @deprecated use slotId */
  gameSlotId?: string;
  playCode?: string | null;
  staticCode?: string | null;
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
  playerStatus?: PlayerStatus;
  operationMode?: "MANUAL" | "AUTO";
  category?: GameCategory;
  isBigGame?: boolean;
  isChainGame?: boolean;
  isBonus?: boolean;
  entryFee: number;
  prizePool: number;
  prizeAmount?: number;
  fixedPrizeAmount?: number | null;
  maxCartelasPerPlayer?: number | null;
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
  winnerPayouts?: WinnerPayout[];
  winnerResults?: SessionWinnerResult[];
}

export interface OperationsSnapshot {
  liveGame: GameSession | null;
  checkingGame: GameSession | null;
  registrationOpenGame: GameSession | null;
  /** Upcoming slots in backend priority order (may not have a session yet). */
  queue: QueueSlot[];
  serverNow?: string;
  bigGameLiveElsewhere?: { sessionId: string; phase: "live" | "held" } | null;
  bigGameNextRegistration?: {
    sessionId: string;
    slotId: string;
    roundIndex: number;
    roundCount?: number | null;
    scheduledStartAt?: string | null;
    registrationOpensAt?: string | null;
    registeredCartelasCount?: number;
    playCode?: string | null;
    staticCode?: string | null;
  } | null;
}

export interface QueueSlot {
  slotId: string;
  sessionId: string | null;
  name: string | null;
  ruleKey: string | null;
  category: GameCategory;
  entryFee: number;
  scheduledStartAt: string | null;
}

export interface CalledNumberEntry {
  id?: string;
  number: number;
  letter: "B" | "I" | "N" | "G" | "O";
  order: number;
  callOrder?: number;
  calledAt?: string;
}

export type RegistrationOwner = "ME" | "OTHER" | "RESERVED_ME" | "RESERVED_OTHER";

export interface RegistrationCartelaSummary {
  cartelaId: string;
  cartelaNumber: number;
  owner: RegistrationOwner;
  status: string;
  expiresAt?: string;
}

export interface SessionRegistrationState {
  sessionId: string;
  cartelas: RegistrationCartelaSummary[];
  myCartelaIds: string[];
  entryFee: number;
  maxCartelasPerPlayer: number | null;
  remainingFreeCartelas: number | null;
  registeredCartelasCount: number;
}

export interface CartelaReservationResult {
  id: string;
  cartelaId: string;
  cartelaNumber?: number;
  expiresAt: string;
  status: string;
  /** The board, returned with the hold (boards are only visible once held/registered). */
  matrix?: number[][];
}

export interface BulkReservationResult {
  sessionId: string;
  reservations: CartelaReservationResult[];
  failures: Array<{ cartelaId: string; reason: string }>;
}

export interface BigGameRoundWinnerSummary {
  userId?: string;
  fullName?: string;
  cartelaNumber: number;
  amount: number;
}

export interface BigGameRoundSummary {
  roundIndex: number;
  sessionId?: string | null;
  status?: string;
  prizeAmount: number;
  winners: BigGameRoundWinnerSummary[];
}

export interface BigGameSlotItem {
  slot: GameSlotSummary;
  session?: GameSession | null;
  myTicketCount?: number;
}

export interface BigGameCurrentState {
  session: GameSession;
  nextRoundRegistration: GameSession | null;
  bigGameName: string | null;
  bigGameTicketBalance: number;
  bigGameTicketSlotId: string | null;
  heldWaitingForLiveSlot: boolean;
  blockingLiveGame: {
    sessionId: string | null;
    playCode: string | null;
    category: string | null;
    status: GameStatus | null;
  } | null;
  previousRound: BigGameRoundSummary | null;
  finishedRounds: BigGameRoundSummary[];
}

export interface BigGameSlotRoundWinners {
  slotId: string;
  roundCount: number;
  rounds: Array<{
    roundIndex: number;
    sessionId: string;
    status: string;
    prizeAmount: number;
    winnerResults: SessionWinnerResult[];
  }>;
}

export interface ChainSessionRoundWinners {
  sessionId: string;
  roundCount: number;
  rounds: Array<{
    roundIndex: number;
    status: string;
    outcome?: string;
    gameRuleKey?: string | null;
    gameRuleName?: string | null;
    winningBallLetter?: string | null;
    winningBallNumber?: number | null;
    prizeAmount: number;
    winnerResults: SessionWinnerResult[];
  }>;
}

export interface AppDisplayConfig {
  bigGameAnnouncementEnabled: boolean;
  winnerPhoneDisplayMode: string;
}

export interface CompletedPatternShape {
  type?: string | null;
  key?: string | null;
  name?: string | null;
  cellIndices: number[];
}

/** A winning card, as shown in the result dialog. */
export interface SessionWinnerResult {
  gameCartelaId: string;
  cartelaId: string;
  cartelaNumber: number;
  isMine: boolean;
  amount: number;
  phoneNumber?: string | null;
  /** 5 columns × 5 rows; 0 marks the FREE cell. */
  matrix: number[][];
  /** Flat cell indices (row * 5 + col) of the completed pattern(s). */
  winningCellIndices: number[];
  /** Individual completed patterns with key/type/cellIndices for overlay rendering. */
  completedPatterns?: CompletedPatternShape[];
  /** Numbers of the completed pattern(s), when the payload names numbers but not cells. */
  patternNumbers?: number[];
  winningBallCellIndex: number | null;
  lastCalledNumber: { letter: string; number: number } | null;
}

export interface GameTimeConfig {
  registrationDurationSeconds: number;
  autoCallIntervalSeconds: number;
  winnerWindowSeconds: number;
  cartelaHoldSeconds: number;
  bulkSelectionHoldSeconds: number;
  finishedResultDisplaySeconds: number;
}
