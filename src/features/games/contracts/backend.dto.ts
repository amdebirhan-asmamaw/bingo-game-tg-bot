/**
 * Wire contracts for the FriendsBingo NestJS backend (after the API client unwraps the
 * `{ success, data }` envelope). These mirror the backend serializers exactly and
 * are consumed ONLY by `games.mappers.ts`; UI code works with the domain types.
 *
 * Sources (FriendsBingo-backend/src):
 * - games/dto/game-operations.dto.ts            → OperationItemDto / OperationsDto
 * - games/games.mapper.ts serializeGameSession  → SessionDto
 * - games/registration-state.builder.ts         → RegistrationStateDto
 * - called-numbers/called-numbers.service.ts    → CalledNumbersDto
 * - games/session-winner-results.builder.ts     → WinnerResultDto
 * - bingo-claims/*                              → ClaimResponseDto / ClaimStatusDto
 *
 * Money and decimals are strings on the wire; dates are ISO strings.
 */

export type WireGameStatus =
  | "NEXT"
  | "READY"
  | "PLAYING"
  | "CHECKING"
  | "WINNER_WINDOW"
  | "FINISHED"
  | "NO_WINNER"
  | "CANCELLED";

export type WireGameCategory = "NORMAL" | "BONUS" | "BIG_GOTD" | "BIG_GAME" | "CHAIN_GAME";

export interface GameRuleDto {
  id: string;
  key: string;
  name: string;
}

export interface WinnerPayoutDto {
  cartelaId: string;
  cartelaNumber: number;
  amount: string;
  owner?: "ME" | "OTHER";
}

export interface OperationItemDto {
  slotId: string;
  sessionId: string | null;
  staticCode: string;
  playCode: string | null;
  rawStatus: WireGameStatus;
  playerStatus: "registrationOpen" | "playing" | "winnerWindow" | "checking" | "finished" | "cancelled";
  gameRule: GameRuleDto | null;
  category: WireGameCategory;
  isBonus: boolean;
  isBigGame: boolean;
  fixedPrizeAmount?: string | null;
  maxCartelasPerPlayer?: number | null;
  roundCount?: number | null;
  currentRound?: number | null;
  roundIndex?: number | null;
  roundPrizes?: string[] | null;
  roundPrizeAmount?: string | null;
  entryFee: string;
  prizePerCartela: string;
  prizeAmount: string;
  registeredCartelasCount: number;
  calledNumbersCount: number;
  sortOrder: number | null;
  operationMode: "MANUAL" | "AUTO";
  registrationDurationSeconds: number | null;
  autoCallIntervalSeconds: number | null;
  registrationOpensAt: string | null;
  scheduledStartAt: string | null;
  canRegister: boolean;
  winnerWindowEndsAt?: string | null;
  noWinnerGraceEndsAt?: string | null;
  noWinnerReason?: string | null;
  nextAutoCallAt?: string | null;
  winnerPayoutsSummary?: WinnerPayoutDto[];
  latestCalledNumber?: { letter: string; number: number; order: number } | null;
  /** Present when the item was built from a full session payload. */
  roundPausedUntil?: string | null;
  cancelledReason?: string | null;
}

export interface OperationsDto {
  liveGame: OperationItemDto | null;
  checkingGame: OperationItemDto | null;
  registrationOpenGame: OperationItemDto | null;
  queue: OperationItemDto[];
  operationsState?: "active" | "handoff" | "idle";
  operationsVersion?: number;
  timestamp?: string;
  serverNow?: string;
  bigGameLiveElsewhere?: { sessionId: string; phase: "live" | "held" };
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
  };
}

export interface SessionDto {
  id: string;
  sessionId?: string;
  gameSlotId: string;
  staticCode?: string;
  playCode: string | null;
  name?: string;
  gameRule: GameRuleDto | null;
  category: WireGameCategory;
  isBonus?: boolean;
  isBigGame?: boolean;
  isChainGame?: boolean;
  fixedPrizeAmount?: string | null;
  maxCartelasPerPlayer?: number | null;
  roundCount?: number | null;
  roundIndex?: number | null;
  currentRound?: number | null;
  roundPrizes?: string[] | null;
  roundGameRuleIds?: string[] | null;
  roundPrizeAmount?: string | null;
  roundPausedUntil?: string | null;
  nextRoundStartsAt?: string | null;
  entryFee: string;
  prizePerCartela?: string;
  prizeAmount: string;
  status: WireGameStatus;
  startedAt?: string | null;
  finishedAt?: string | null;
  cancelledReason?: string | null;
  noWinnerGraceEndsAt?: string | null;
  winnerWindowStartedAt?: string | null;
  winnerWindowEndsAt?: string | null;
  registrationOpensAt?: string | null;
  scheduledStartAt?: string | null;
  nextAutoCallAt?: string | null;
  updatedAt?: string;
  registrationOpen?: boolean;
  registeredCartelasCount?: number;
  calledNumbersCount?: number;
  gameSlot?: { id: string; operationMode?: "MANUAL" | "AUTO" };
  winnerPayoutsSummary?: WinnerPayoutDto[];
  winnerResults?: WinnerResultDto[];
}

export interface CalledNumberDto {
  id?: string;
  letter: string;
  number: number;
  order: number;
  createdAt?: string;
}

export interface CalledNumbersDto {
  totalCount: number;
  calledNumbers: CalledNumberDto[];
}

/** Columns hold numbers; the centre of `n` is the string "FREE". */
export type CartelaColumnDto = Array<number | string | null>;

export interface CartelaBoardDto {
  id: string;
  number: number;
  b: CartelaColumnDto;
  i: CartelaColumnDto;
  n: CartelaColumnDto;
  g: CartelaColumnDto;
  o: CartelaColumnDto;
}

export interface CartelaCatalogItemDto {
  id: string;
  number: number;
}

export interface GameCartelaDto {
  id: string;
  gameSessionId: string;
  userId?: string;
  cartelaId: string;
  status: "REGISTERED" | "WINNER" | "BLOCKED" | "CANCELLED";
  isWinner?: boolean;
  paymentSource?: string | null;
  blockReason?: string | null;
  activeNumberWhenBlocked?: { letter: string; number: number } | null;
  cartela: CartelaBoardDto;
}

export interface BulkRegisterResponseDto {
  sessionId: string;
  successes: GameCartelaDto[];
  failures: Array<{ cartelaId: string; cartelaNumber: number; reason: string }>;
  myCartelas?: GameCartelaDto[];
}

export interface RegistrationCartelaSummaryDto {
  cartelaId: string;
  cartelaNumber: number;
  owner: "ME" | "OTHER" | "RESERVED_ME" | "RESERVED_OTHER";
  status: "REGISTERED" | "RESERVED" | "WINNER" | "BLOCKED" | "CANCELLED";
  expiresAt?: string;
  paymentSource?: string | null;
}

export interface RegistrationStateDto {
  sessionId: string;
  registeredCartelasSummary: RegistrationCartelaSummaryDto[];
  myCartelaIds: string[];
  category?: WireGameCategory;
  entryFee: string;
  fixedPrizeAmount?: string | null;
  maxCartelasPerPlayer: number | null;
  remainingFreeCartelas: number | null;
  registeredCartelasCount: number;
  reservedCartelasCount: number;
}

export interface ReservationDto {
  id: string;
  gameSessionId: string;
  cartelaId: string;
  expiresAt: string;
  status: string;
  cartela?: CartelaBoardDto;
}

export interface CompletedPatternDto {
  type?: string;
  key?: string;
  name?: string;
  numbers?: number[];
  cells?: Array<[number, number]>;
  /** Some payloads send flat indices (row * 5 + col) instead of `cells`. */
  cellIndices?: number[];
}

export interface WinnerResultDto {
  gameCartelaId: string;
  cartelaId: string;
  cartelaNumber: number;
  owner?: "ME" | "OTHER";
  phoneNumber?: string | null;
  amount: string;
  b: CartelaColumnDto;
  i: CartelaColumnDto;
  n: CartelaColumnDto;
  g: CartelaColumnDto;
  o: CartelaColumnDto;
  completedPatterns?: CompletedPatternDto[];
  winningBallCellIndex?: number | null;
  lastCalledNumber?: { letter: string; number: number } | null;
}

export type WireClaimStatus =
  | "PENDING"
  | "CHECKING"
  | "VALID"
  | "INVALID"
  | "FAILED"
  | "ALREADY_RESOLVED";

export interface ClaimResponseDto {
  claim?: {
    id?: string;
    claimAttemptId?: string;
    gameCartelaId?: string;
    status: WireClaimStatus;
    reason?: string | null;
    reasonCode?: string | null;
    failureCode?: string | null;
  };
  /** Present on the status endpoint (`GET …/bingo-claims/:attemptId`). */
  status?: WireClaimStatus;
  claimAttemptId?: string;
  isWinner?: boolean;
  gameStatus?: WireGameStatus;
  gameCartelaStatus?: GameCartelaDto["status"];
  reasonCode?: string | null;
  failureCode?: string | null;
  retryAllowed?: boolean;
  winnerWindowEndsAt?: string | null;
  nextAutoCallAt?: string | null;
  message?: string;
}

export interface TimeConfigDto {
  registrationDurationSeconds?: number;
  autoCallIntervalSeconds?: number;
  winnerWindowSeconds?: number;
  cartelaHoldSeconds?: number;
  bulkSelectionHoldSeconds?: number;
  finishedResultDisplaySeconds?: number;
  serverNow?: string;
}

export interface DisplayConfigDto {
  bigGamePromotionCardEnabled?: boolean;
  bigGameAnnouncementEnabled?: boolean;
  winnerPhoneDisplayMode?: string;
}

export interface BulkReserveResponseDto {
  sessionId: string;
  reservations: ReservationDto[];
  failures: Array<{ cartelaId: string; reason: string }>;
}

export interface BigGameRoundSummaryDto {
  roundIndex: number;
  sessionId?: string | null;
  status?: string;
  prizeAmount?: string | number | null;
  winners?: Array<{
    userId?: string;
    fullName?: string;
    cartelaNumber: number;
    amount: string | number;
  }>;
}

export interface BigGameCurrentDto extends SessionDto {
  registeredByMoneyCount?: number;
  registeredByTicketCount?: number;
  registeredByCarriedCount?: number;
  heldWaitingForLiveSlot?: boolean;
  blockingLiveGame?: {
    sessionId?: string;
    playCode?: string | null;
    category?: string;
    status?: WireGameStatus;
  } | null;
  previousRound?: BigGameRoundSummaryDto | null;
  finishedRounds?: BigGameRoundSummaryDto[];
  bigGameTicketBalance?: number;
  bigGameTicketSlotId?: string | null;
  bigGameName?: string | null;
  nextRoundRegistration?: BigGameCurrentDto | null;
}
