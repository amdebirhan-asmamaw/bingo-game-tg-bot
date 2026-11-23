/**
 * Wire → domain mapping for the game flow. Pure functions, no I/O: every API
 * call and socket payload goes through here so the UI sees one stable shape.
 */
import { columnsToMatrix } from "@/features/cartelas/cartelas.mappers";
import { letterForBall } from "@/lib/theme/bingo-colors";
import type {
  CalledNumbersDto,
  ClaimResponseDto,
  OperationItemDto,
  OperationsDto,
  RegistrationStateDto,
  ReservationDto,
  TimeConfigDto,
  WinnerPayoutDto,
  WinnerResultDto,
  WireClaimStatus,
} from "./contracts/backend.dto";
import type { CalledBall } from "./live-state-engine";
import type {
  CartelaReservationResult,
  GameSession,
  GameStatus,
  GameTimeConfig,
  OperationsSnapshot,
  QueueSlot,
  RegistrationOwner,
  SessionRegistrationState,
  SessionWinnerResult,
  WinnerPayout,
} from "./games.types";

type Raw = Record<string, unknown>;

const GAME_STATUSES: ReadonlySet<GameStatus> = new Set([
  "NEXT",
  "READY",
  "PLAYING",
  "CHECKING",
  "WINNER_WINDOW",
  "FINISHED",
  "NO_WINNER",
  "CANCELLED",
]);

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  return value == null ? null : toNumber(value);
}

function toIso(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

function asRecord(value: unknown): Raw | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : null;
}

export function toGameStatus(value: unknown): GameStatus | null {
  return typeof value === "string" && GAME_STATUSES.has(value as GameStatus)
    ? (value as GameStatus)
    : null;
}

function mapWinnerPayouts(list: unknown): WinnerPayout[] | undefined {
  if (!Array.isArray(list)) return undefined;
  return (list as WinnerPayoutDto[]).map((p) => ({
    cartelaId: p.cartelaId,
    cartelaNumber: toNumber(p.cartelaNumber),
    amount: toNumber(p.amount),
    owner: p.owner,
  }));
}

/**
 * Normalises any session-shaped payload: an operations item, `GET /games/sessions/:id`,
 * a `game:status_changed` session, or a `game:finished` slot+session snapshot.
 * Returns null when the payload carries no session id or no known status.
 */
export function mapSession(input: unknown): GameSession | null {
  const raw = asRecord(input);
  if (!raw) return null;

  // Slot-shaped payloads (`game:finished`) carry the slot id in `id` and the session in `sessionId`.
  const sessionId = (raw.sessionId as string | null | undefined) ?? (raw.id as string | undefined);
  const status = toGameStatus(raw.rawStatus ?? raw.status);
  if (!sessionId || !status) return null;

  const gameSlot = asRecord(raw.gameSlot);
  const slotId =
    (raw.slotId as string | undefined) ??
    (raw.gameSlotId as string | undefined) ??
    (gameSlot?.id as string | undefined) ??
    (raw.sessionId && raw.id && raw.id !== raw.sessionId ? (raw.id as string) : undefined) ??
    null;

  const gameRule = (asRecord(raw.gameRule) as GameSession["gameRule"]) ?? null;
  const category = (raw.category as string | undefined) ?? undefined;
  const prizeAmount = toNumber(raw.prizeAmount);
  const registeredCount = toNumber(raw.registeredCartelasCount);
  const operationMode =
    (raw.operationMode as "MANUAL" | "AUTO" | undefined) ??
    (gameSlot?.operationMode as "MANUAL" | "AUTO" | undefined);

  const registrationOpen =
    typeof raw.registrationOpen === "boolean"
      ? raw.registrationOpen
      : typeof raw.canRegister === "boolean"
        ? raw.canRegister
        : undefined;

  return {
    id: sessionId,
    slotId,
    gameSlotId: slotId ?? undefined,
    playCode: (raw.playCode as string | null | undefined) ?? null,
    staticCode: (raw.staticCode as string | null | undefined) ?? null,
    gameNumber: (raw.playCode as string | undefined) || sessionId.slice(-5),
    status,
    playerStatus: raw.playerStatus as GameSession["playerStatus"],
    operationMode,
    category,
    isBigGame: Boolean(raw.isBigGame ?? category === "BIG_GAME"),
    isChainGame: Boolean(raw.isChainGame ?? category === "CHAIN_GAME"),
    isBonus: Boolean(raw.isBonus ?? category === "BONUS"),
    gameRule,
    ruleType: gameRule?.key ?? "ONE_LINE",
    entryFee: toNumber(raw.entryFee),
    prizeAmount,
    prizePool: prizeAmount,
    fixedPrizeAmount: toNullableNumber(raw.fixedPrizeAmount),
    maxCartelasPerPlayer: raw.maxCartelasPerPlayer == null ? null : toNumber(raw.maxCartelasPerPlayer),
    roundIndex: toNumber(raw.roundIndex ?? raw.currentRound, 1),
    roundCount: toNumber(raw.roundCount, 1),
    currentRound: toNumber(raw.currentRound, 1),
    roundPrizes: (raw.roundPrizes as string[] | null | undefined) ?? null,
    roundGameRuleIds: (raw.roundGameRuleIds as string[] | null | undefined) ?? null,
    roundPrizeAmount: raw.roundPrizeAmount != null ? toNumber(raw.roundPrizeAmount) : prizeAmount,
    roundPausedUntil: toIso(raw.roundPausedUntil),
    nextRoundStartsAt: toIso(raw.nextRoundStartsAt),
    roundResults: Array.isArray(raw.roundResults)
      ? (raw.roundResults as GameSession["roundResults"])
      : undefined,
    registeredCartelasCount: registeredCount,
    registeredCount,
    calledNumbersCount: toNumber(raw.calledNumbersCount),
    registrationOpen,
    registrationOpensAt: toIso(raw.registrationOpensAt),
    scheduledStartAt: toIso(raw.scheduledStartAt),
    winnerWindowStartedAt: toIso(raw.winnerWindowStartedAt),
    winnerWindowEndsAt: toIso(raw.winnerWindowEndsAt),
    noWinnerGraceEndsAt: toIso(raw.noWinnerGraceEndsAt),
    nextAutoCallAt: toIso(raw.nextAutoCallAt),
    cancelledReason: (raw.cancelledReason as string | null | undefined) ?? null,
    startedAt: toIso(raw.startedAt),
    finishedAt: toIso(raw.finishedAt),
    updatedAt: toIso(raw.updatedAt) ?? undefined,
    winnerPayouts: mapWinnerPayouts(raw.winnerPayoutsSummary),
    winnerResults: Array.isArray(raw.winnerResults)
      ? mapWinnerResults(raw.winnerResults)
      : undefined,
  };
}

export function mapOperationItem(dto: OperationItemDto | null | undefined): GameSession | null {
  return mapSession(dto);
}

function mapQueueSlot(item: OperationItemDto): QueueSlot {
  return {
    slotId: item.slotId,
    sessionId: item.sessionId ?? null,
    name: item.gameRule?.name ?? item.staticCode ?? null,
    ruleKey: item.gameRule?.key ?? null,
    category: item.category,
    entryFee: toNumber(item.entryFee),
    scheduledStartAt: toIso(item.scheduledStartAt),
  };
}

export function mapOperations(input: unknown): OperationsSnapshot {
  const raw = (asRecord(input) ?? {}) as Partial<OperationsDto>;
  const queue = Array.isArray(raw.queue)
    ? raw.queue.filter((item) => item && typeof item.slotId === "string").map(mapQueueSlot)
    : [];
  return {
    liveGame: mapOperationItem(raw.liveGame),
    checkingGame: mapOperationItem(raw.checkingGame),
    registrationOpenGame: mapOperationItem(raw.registrationOpenGame),
    queue,
    serverNow: raw.serverNow ?? raw.timestamp,
    bigGameLiveElsewhere: raw.bigGameLiveElsewhere ?? null,
  };
}

/** Pick the session the arena should follow, in mobile's priority order. */
export function pickActiveSession(ops: OperationsSnapshot | undefined | null): GameSession | null {
  if (!ops) return null;
  return ops.liveGame ?? ops.checkingGame ?? ops.registrationOpenGame ?? null;
}

export function findSessionInOperations(
  ops: OperationsSnapshot | undefined | null,
  sessionId: string,
): GameSession | null {
  if (!ops) return null;
  const candidates = [ops.liveGame, ops.checkingGame, ops.registrationOpenGame];
  return candidates.find((s) => s?.id === sessionId) ?? null;
}

/** Lifecycle rank: a session never moves backwards, so the higher rank is the fresher view. */
const STATUS_RANK: Record<GameStatus, number> = {
  NEXT: 0,
  READY: 1,
  PLAYING: 2,
  CHECKING: 2,
  WINNER_WINDOW: 3,
  FINISHED: 4,
  NO_WINNER: 4,
  CANCELLED: 4,
};

export const TERMINAL_STATUSES: ReadonlySet<GameStatus> = new Set(["FINISHED", "NO_WINNER", "CANCELLED"]);

export function isTerminalStatus(status: GameStatus | null | undefined): boolean {
  return status != null && TERMINAL_STATUSES.has(status);
}

/**
 * Combine the operations entry and the session detail for the same session.
 * The detail carries more fields (round pause, cancel reason); the status comes
 * from whichever view is further along the lifecycle so a stale cache can never
 * move the UI backwards.
 */
export function mergeSessionViews(
  fromOps: GameSession | null | undefined,
  detail: GameSession | null | undefined,
): GameSession | null {
  if (!fromOps) return detail ?? null;
  if (!detail || detail.id !== fromOps.id) return fromOps;
  const opsAhead = STATUS_RANK[fromOps.status] > STATUS_RANK[detail.status];
  const base: GameSession = opsAhead ? { ...detail, ...stripUndefined(fromOps) } : { ...fromOps, ...stripUndefined(detail) };
  return {
    ...base,
    calledNumbersCount: Math.max(fromOps.calledNumbersCount ?? 0, detail.calledNumbersCount ?? 0),
    slotId: base.slotId ?? fromOps.slotId ?? detail.slotId,
  };
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}


function mapCalledBall(item: Raw, fallbackOrder: number): CalledBall | null {
  const number = toNumber(item.number, NaN);
  if (!Number.isInteger(number) || number < 1 || number > 75) return null;
  return {
    number,
    letter: typeof item.letter === "string" && item.letter ? item.letter : letterForBall(number),
    order: toNumber(item.order ?? item.callOrder, fallbackOrder),
    calledAt: toIso(item.createdAt ?? item.calledAt) ?? undefined,
  };
}

export function mapCalledNumbers(input: unknown): CalledBall[] {
  const raw = asRecord(input) as Partial<CalledNumbersDto> | null;
  const list = Array.isArray(input)
    ? input
    : Array.isArray(raw?.calledNumbers)
      ? raw.calledNumbers
      : [];
  return (list as Raw[])
    .map((item, idx) => mapCalledBall(item, idx + 1))
    .filter((b): b is CalledBall => b !== null)
    .sort((a, b) => a.order - b.order);
}

export function mapCalledBallPayload(payload: unknown): CalledBall | null {
  const raw = asRecord(payload);
  return raw ? mapCalledBall(raw, 0) : null;
}

export function mapRegistrationState(input: unknown): SessionRegistrationState | null {
  const raw = asRecord(input) as Partial<RegistrationStateDto> | null;
  if (!raw?.sessionId) return null;
  const summary = Array.isArray(raw.registeredCartelasSummary) ? raw.registeredCartelasSummary : [];
  return {
    sessionId: raw.sessionId,
    cartelas: summary.map((item) => ({
      cartelaId: item.cartelaId,
      cartelaNumber: toNumber(item.cartelaNumber),
      owner: item.owner as RegistrationOwner,
      status: item.status,
      expiresAt: item.expiresAt,
    })),
    myCartelaIds: Array.isArray(raw.myCartelaIds) ? raw.myCartelaIds : [],
    entryFee: toNumber(raw.entryFee),
    maxCartelasPerPlayer: raw.maxCartelasPerPlayer == null ? null : toNumber(raw.maxCartelasPerPlayer),
    remainingFreeCartelas:
      raw.remainingFreeCartelas == null ? null : toNumber(raw.remainingFreeCartelas),
    registeredCartelasCount: toNumber(raw.registeredCartelasCount),
  };
}

export function mapReservation(dto: ReservationDto, cartelaNumber?: number): CartelaReservationResult {
  return {
    id: dto.id,
    cartelaId: dto.cartelaId,
    cartelaNumber: dto.cartela?.number != null ? toNumber(dto.cartela.number) : cartelaNumber,
    expiresAt: dto.expiresAt,
    status: dto.status,
    matrix: dto.cartela ? columnsToMatrix(dto.cartela) : undefined,
  };
}

function patternCellIndices(dto: WinnerResultDto): number[] {
  const indices = new Set<number>();
  for (const pattern of dto.completedPatterns ?? []) {
    for (const cell of pattern.cells ?? []) {
      if (Array.isArray(cell) && cell.length === 2) {
        const [row, col] = cell;
        if (Number.isInteger(row) && Number.isInteger(col)) indices.add(row * 5 + col);
      }
    }
  }
  return [...indices].sort((a, b) => a - b);
}

export function mapWinnerResult(dto: WinnerResultDto): SessionWinnerResult {
  return {
    gameCartelaId: dto.gameCartelaId,
    cartelaId: dto.cartelaId,
    cartelaNumber: toNumber(dto.cartelaNumber),
    isMine: dto.owner === "ME",
    amount: toNumber(dto.amount),
    phoneNumber: dto.phoneNumber ?? null,
    matrix: columnsToMatrix(dto),
    winningCellIndices: patternCellIndices(dto),
    winningBallCellIndex: dto.winningBallCellIndex ?? null,
    lastCalledNumber: dto.lastCalledNumber ?? null,
  };
}

export function mapWinnerResults(input: unknown): SessionWinnerResult[] {
  const raw = asRecord(input);
  const list = Array.isArray(input)
    ? input
    : Array.isArray(raw?.winnerResults)
      ? (raw.winnerResults as unknown[])
      : [];
  return (list as WinnerResultDto[])
    .filter((item) => item && typeof item.gameCartelaId === "string")
    .map(mapWinnerResult);
}

export type ClaimOutcomeStatus = WireClaimStatus;

export interface ClaimOutcome {
  claimAttemptId: string | null;
  status: ClaimOutcomeStatus;
  isWinner: boolean;
  reasonCode: string | null;
  retryAllowed: boolean;
  gameStatus: GameStatus | null;
  winnerWindowEndsAt: string | null;
  message: string | null;
}

/** Works for both `POST …/bingo` (nested `claim`) and `GET …/bingo-claims/:id` (flat). */
export function mapClaimResponse(input: unknown): ClaimOutcome {
  const raw = (asRecord(input) ?? {}) as ClaimResponseDto;
  const status: WireClaimStatus = raw.claim?.status ?? raw.status ?? "PENDING";
  return {
    claimAttemptId: raw.claim?.claimAttemptId ?? raw.claimAttemptId ?? null,
    status: raw.isWinner === true && status !== "VALID" ? "VALID" : status,
    isWinner: raw.isWinner === true || status === "VALID",
    reasonCode: raw.claim?.reasonCode ?? raw.reasonCode ?? raw.claim?.failureCode ?? raw.failureCode ?? null,
    retryAllowed: raw.retryAllowed === true,
    gameStatus: toGameStatus(raw.gameStatus),
    winnerWindowEndsAt: toIso(raw.winnerWindowEndsAt),
    message: raw.claim?.reason ?? raw.message ?? null,
  };
}

const TIME_CONFIG_DEFAULTS: GameTimeConfig = {
  registrationDurationSeconds: 180,
  autoCallIntervalSeconds: 18,
  winnerWindowSeconds: 25,
  cartelaHoldSeconds: 10,
  bulkSelectionHoldSeconds: 120,
  finishedResultDisplaySeconds: 60,
};

export function mapTimeConfig(input: unknown): GameTimeConfig {
  const raw = (asRecord(input) ?? {}) as TimeConfigDto;
  const pick = (key: keyof GameTimeConfig) => {
    const value = toNumber(raw[key], NaN);
    return Number.isFinite(value) && value > 0 ? value : TIME_CONFIG_DEFAULTS[key];
  };
  return {
    registrationDurationSeconds: pick("registrationDurationSeconds"),
    autoCallIntervalSeconds: pick("autoCallIntervalSeconds"),
    winnerWindowSeconds: pick("winnerWindowSeconds"),
    cartelaHoldSeconds: pick("cartelaHoldSeconds"),
    bulkSelectionHoldSeconds: pick("bulkSelectionHoldSeconds"),
    finishedResultDisplaySeconds: pick("finishedResultDisplaySeconds"),
  };
}

export { TIME_CONFIG_DEFAULTS };
