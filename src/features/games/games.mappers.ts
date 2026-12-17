/**
 * Wire → domain mapping for the game flow. Pure functions, no I/O: every API
 * call and socket payload goes through here so the UI sees one stable shape.
 */
import { flattenCartelaMatrix } from "@/features/cartelas/cartela-evaluator";
import { columnsToMatrix } from "@/features/cartelas/cartelas.mappers";
import { letterForBall } from "@/lib/theme/bingo-colors";
import type {
  BigGameCurrentDto,
  BigGameRoundSummaryDto,
  CalledNumbersDto,
  ClaimResponseDto,
  DisplayConfigDto,
  OperationItemDto,
  OperationsDto,
  RegistrationStateDto,
  ReservationDto,
  TimeConfigDto,
  WinnerPayoutDto,
  WinnerResultDto,
  WireClaimStatus,
} from "./contracts/backend.dto";
import type { SessionCartelaChangeEvent } from "@/lib/socket/socket-payloads";
import type { CalledBall } from "./live-state-engine";
import type {
  AppDisplayConfig,
  BigGameCurrentState,
  BigGameRoundSummary,
  BigGameSlotRoundWinners,
  CartelaReservationResult,
  ChainRoundResult,
  ChainSessionRoundWinners,
  CompletedPatternShape,
  GameSession,
  GameStatus,
  GameTimeConfig,
  OperationsSnapshot,
  QueueSlot,
  RegistrationCartelaSummary,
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
    roundPrizeAmount: raw.roundPrizeAmount != null ? toNumber(raw.roundPrizeAmount) : undefined,
    roundPausedUntil: raw.roundPausedUntil === undefined ? undefined : toIso(raw.roundPausedUntil),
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
    // Only operations items carry it. Absent (session detail, status events) must stay
    // `undefined` so merging keeps the known time; an explicit null means "paused".
    nextAutoCallAt: raw.nextAutoCallAt === undefined ? undefined : toIso(raw.nextAutoCallAt),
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
    bigGameNextRegistration: raw.bigGameNextRegistration ?? null,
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
function isDecidedRoundEntry(round: ChainRoundResult): boolean {
  if (round.isDecided !== undefined) return round.isDecided;
  const tag = round.outcome || round.state || "";
  return tag === "WON" || tag === "NO_WINNER" || tag === "FORFEITED";
}

function isOpsViewAhead(fromOps: GameSession, detail: GameSession): boolean {
  const opsRank = STATUS_RANK[fromOps.status];
  const detailRank = STATUS_RANK[detail.status];
  // Terminal states always dominate non-terminal ones.
  if (opsRank >= 4 || detailRank >= 4) {
    return opsRank > detailRank;
  }
  if (fromOps.isChainGame || detail.isChainGame) {
    const opsRound = fromOps.roundIndex ?? fromOps.currentRound ?? 1;
    const detailRound = detail.roundIndex ?? detail.currentRound ?? 1;
    if (opsRound !== detailRound) return opsRound > detailRound;
    const opsDecided = (fromOps.roundResults ?? []).filter(isDecidedRoundEntry).length;
    const detailDecided = (detail.roundResults ?? []).filter(isDecidedRoundEntry).length;
    if (opsDecided !== detailDecided) return opsDecided > detailDecided;
  }
  return opsRank > detailRank;
}

export function mergeSessionViews(
  fromOps: GameSession | null | undefined,
  detail: GameSession | null | undefined,
): GameSession | null {
  if (!fromOps) return detail ?? null;
  if (!detail || detail.id !== fromOps.id) return fromOps;
  const opsAhead = isOpsViewAhead(fromOps, detail);
  const base: GameSession = opsAhead ? { ...detail, ...stripUndefined(fromOps) } : { ...fromOps, ...stripUndefined(detail) };
  const roundResults =
    base.roundResults && base.roundResults.length > 0
      ? base.roundResults
      : (detail.roundResults && detail.roundResults.length > 0
          ? detail.roundResults
          : fromOps.roundResults);
  return {
    ...base,
    calledNumbersCount: Math.max(fromOps.calledNumbersCount ?? 0, detail.calledNumbersCount ?? 0),
    slotId: base.slotId ?? fromOps.slotId ?? detail.slotId,
    roundPrizeAmount: base.roundPrizeAmount ?? fromOps.roundPrizeAmount ?? detail.roundPrizeAmount,
    ...(roundResults !== undefined ? { roundResults } : {}),
    // A finished session has no inter-round pause; never keep a stale one from either view.
    ...(isTerminalStatus(base.status) ? { roundPausedUntil: null } : {}),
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

function mapCompletedPatterns(dto: WinnerResultDto, matrix: number[][]): CompletedPatternShape[] {
  const flat = flattenCartelaMatrix(matrix);
  const indexByNumber = new Map<number, number>();
  flat.forEach((n, idx) => {
    if (n != null && !indexByNumber.has(n)) indexByNumber.set(n, idx);
  });

  return (dto.completedPatterns ?? []).map((pattern) => {
    const indices = new Set<number>();
    for (const cell of pattern.cells ?? []) {
      if (Array.isArray(cell) && cell.length === 2) {
        const [row, col] = cell;
        if (Number.isInteger(row) && Number.isInteger(col) && row >= 0 && row < 5 && col >= 0 && col < 5) {
          indices.add(row * 5 + col);
        }
      }
    }
    for (const idx of pattern.cellIndices ?? []) {
      if (Number.isInteger(idx) && idx >= 0 && idx < 25) indices.add(idx);
    }
    if (indices.size === 0) {
      for (const n of pattern.numbers ?? []) {
        const idx = indexByNumber.get(n);
        if (idx != null) indices.add(idx);
      }
    }
    return {
      type: pattern.type ?? null,
      key: pattern.key ?? null,
      name: pattern.name ?? null,
      cellIndices: [...indices].sort((a, b) => a - b),
    };
  });
}

function patternNumbers(dto: WinnerResultDto): number[] {
  const numbers = new Set<number>();
  for (const pattern of dto.completedPatterns ?? []) {
    for (const n of pattern.numbers ?? []) if (Number.isInteger(n) && n > 0) numbers.add(n);
  }
  return [...numbers];
}

export function mapWinnerResult(dto: WinnerResultDto): SessionWinnerResult {
  const matrix = columnsToMatrix(dto);
  const completedPatterns = mapCompletedPatterns(dto, matrix);
  const winningCellIndices = [
    ...new Set(completedPatterns.flatMap((p) => p.cellIndices)),
  ].sort((a, b) => a - b);

  return {
    gameCartelaId: dto.gameCartelaId,
    cartelaId: dto.cartelaId,
    cartelaNumber: toNumber(dto.cartelaNumber),
    isMine: dto.owner === "ME",
    amount: toNumber(dto.amount),
    phoneNumber: dto.phoneNumber ?? null,
    matrix,
    winningCellIndices,
    completedPatterns,
    patternNumbers: patternNumbers(dto),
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

export function mapDisplayConfig(input: unknown): AppDisplayConfig {
  const raw = (asRecord(input) ?? {}) as DisplayConfigDto;
  const announcementEnabled =
    raw.bigGamePromotionCardEnabled ?? raw.bigGameAnnouncementEnabled;
  return {
    bigGameAnnouncementEnabled: announcementEnabled !== false,
    winnerPhoneDisplayMode:
      typeof raw.winnerPhoneDisplayMode === "string" && raw.winnerPhoneDisplayMode
        ? raw.winnerPhoneDisplayMode
        : "MASKED",
  };
}

function mapBigGameRoundSummary(dto: BigGameRoundSummaryDto | null | undefined): BigGameRoundSummary | null {
  if (!dto || typeof dto !== "object") return null;
  const winners = Array.isArray(dto.winners)
    ? dto.winners.map((w) => ({
        userId: w.userId,
        fullName: w.fullName,
        cartelaNumber: toNumber(w.cartelaNumber),
        amount: toNumber(w.amount),
      }))
    : [];
  return {
    roundIndex: toNumber(dto.roundIndex, 1),
    sessionId: dto.sessionId ?? null,
    status: dto.status,
    prizeAmount: toNumber(dto.prizeAmount),
    winners,
  };
}

/**
 * Backend `GET /games/big-game/current` returns `null` or a flat `GameSession` object
 * enriched with Big Game metadata (`nextRoundRegistration`, `previousRound`,
 * `finishedRounds`, `heldWaitingForLiveSlot`, `blockingLiveGame`, ticket balance).
 */
export function mapBigGameCurrent(input: unknown): BigGameCurrentState | null {
  if (!input) return null;
  const candidate = Array.isArray(input)
    ? (input[0] as unknown)
    : asRecord(input)?.session
      ? asRecord(input)?.session
      : input;
  const raw = asRecord(candidate) as BigGameCurrentDto | null;
  if (!raw) return null;
  const session = mapSession(raw);
  if (!session) return null;

  const finishedRoundsRaw = Array.isArray(raw.finishedRounds) ? raw.finishedRounds : [];
  const blockingRaw = asRecord(raw.blockingLiveGame);

  return {
    session,
    nextRoundRegistration: raw.nextRoundRegistration ? mapSession(raw.nextRoundRegistration) : null,
    bigGameName:
      typeof raw.bigGameName === "string" && raw.bigGameName.trim()
        ? raw.bigGameName
        : (raw.name ?? null),
    bigGameTicketBalance: toNumber(raw.bigGameTicketBalance),
    bigGameTicketSlotId: raw.bigGameTicketSlotId ?? null,
    heldWaitingForLiveSlot: Boolean(raw.heldWaitingForLiveSlot),
    blockingLiveGame: blockingRaw
      ? {
          sessionId: (blockingRaw.sessionId as string | undefined) ?? null,
          playCode: (blockingRaw.playCode as string | undefined) ?? null,
          category: (blockingRaw.category as string | undefined) ?? null,
          status: toGameStatus(blockingRaw.status),
        }
      : null,
    previousRound: mapBigGameRoundSummary(raw.previousRound),
    finishedRounds: finishedRoundsRaw
      .map((item) => mapBigGameRoundSummary(item))
      .filter((item): item is BigGameRoundSummary => item !== null),
  };
}

export function mapChainRoundPlan(input: unknown): ChainRoundResult[] {
  const raw = asRecord(input);
  const list = Array.isArray(input)
    ? input
    : Array.isArray(raw?.rounds)
      ? (raw.rounds as unknown[])
      : [];
  return (list as Raw[])
    .filter((item) => item && typeof item === "object")
    .map((r, idx) => {
      const ruleObj = asRecord(r.gameRule);
      const state =
        typeof r.state === "string" && r.state
          ? r.state
          : typeof r.outcome === "string" && r.outcome
            ? r.outcome
            : "UPCOMING";
      const isDecided = state !== "CURRENT" && state !== "UPCOMING";
      return {
        roundIndex: toNumber(r.roundIndex, idx + 1),
        gameRuleKey:
          typeof r.gameRuleKey === "string"
            ? r.gameRuleKey
            : typeof ruleObj?.key === "string"
              ? ruleObj.key
              : null,
        gameRuleName:
          typeof r.gameRuleName === "string"
            ? r.gameRuleName
            : typeof ruleObj?.name === "string"
              ? ruleObj.name
              : null,
        prizeAmount: toNumber(r.prizeAmount),
        paidAmount: r.paidAmount == null ? undefined : toNumber(r.paidAmount),
        state,
        outcome: typeof r.outcome === "string" && r.outcome ? r.outcome : state,
        isDecided,
        winningBallLetter: typeof r.winningBallLetter === "string" ? r.winningBallLetter : null,
        winningBallNumber: r.winningBallNumber == null ? null : toNumber(r.winningBallNumber),
        finalizedAt: toIso(r.finalizedAt),
        winners: Array.isArray(r.winners)
          ? (r.winners as Raw[]).map((w) => ({
              gameCartelaId: typeof w.gameCartelaId === "string" ? w.gameCartelaId : undefined,
              cartelaNumber: toNumber(w.cartelaNumber),
              amount: toNumber(w.amount),
              owner: w.owner === "ME" || w.owner === "OTHER" ? w.owner : undefined,
            }))
          : [],
      };
    });
}

export function mapChainSessionRoundWinners(input: unknown): ChainSessionRoundWinners | null {
  const raw = asRecord(input);
  if (!raw || typeof raw.sessionId !== "string") return null;
  const rawRounds = Array.isArray(raw.rounds) ? (raw.rounds as Raw[]) : [];
  return {
    sessionId: raw.sessionId,
    roundCount: toNumber(raw.roundCount, rawRounds.length),
    rounds: rawRounds.map((round) => ({
      roundIndex: toNumber(round.roundIndex, 1),
      status: typeof round.status === "string" ? round.status : "FINISHED",
      outcome: typeof round.outcome === "string" ? round.outcome : undefined,
      gameRuleKey: typeof round.gameRuleKey === "string" ? round.gameRuleKey : null,
      gameRuleName: typeof round.gameRuleName === "string" ? round.gameRuleName : null,
      winningBallLetter: typeof round.winningBallLetter === "string" ? round.winningBallLetter : null,
      winningBallNumber: round.winningBallNumber == null ? null : toNumber(round.winningBallNumber),
      prizeAmount: toNumber(round.prizeAmount),
      winnerResults: mapWinnerResults(round.winnerResults),
    })),
  };
}

export function mapBigGameSlotRoundWinners(input: unknown): BigGameSlotRoundWinners | null {
  const raw = asRecord(input);
  if (!raw || typeof raw.slotId !== "string") return null;
  const rawRounds = Array.isArray(raw.rounds) ? (raw.rounds as Raw[]) : [];
  return {
    slotId: raw.slotId,
    roundCount: toNumber(raw.roundCount, rawRounds.length),
    rounds: rawRounds.map((round) => ({
      roundIndex: toNumber(round.roundIndex, 1),
      sessionId: typeof round.sessionId === "string" ? round.sessionId : "",
      status: typeof round.status === "string" ? round.status : "FINISHED",
      prizeAmount: toNumber(round.prizeAmount),
      winnerResults: mapWinnerResults(round.winnerResults),
    })),
  };
}

export function applySessionCartelaChanges(
  prev: SessionRegistrationState,
  changes: readonly SessionCartelaChangeEvent[],
  currentUserId: string | null,
  registeredCartelasCount?: number | null,
): SessionRegistrationState {
  if (changes.length === 0 && registeredCartelasCount == null) return prev;
  const byCartelaId = new Map<string, RegistrationCartelaSummary>(
    prev.cartelas.map((c) => [c.cartelaId, c]),
  );
  const myIds = new Set(prev.myCartelaIds);

  for (const change of changes) {
    const isMe = Boolean(currentUserId && change.actorUserId && change.actorUserId === currentUserId);
    if (change.owner === "AVAILABLE") {
      byCartelaId.delete(change.cartelaId);
      myIds.delete(change.cartelaId);
      continue;
    }

    const resolvedOwner: RegistrationOwner =
      change.owner === "RESERVED_OTHER" || change.owner === "RESERVED_ME"
        ? isMe || change.owner === "RESERVED_ME"
          ? "RESERVED_ME"
          : "RESERVED_OTHER"
        : isMe || change.owner === "ME"
          ? "ME"
          : "OTHER";

    const status = resolvedOwner.startsWith("RESERVED") ? "RESERVED" : "REGISTERED";
    byCartelaId.set(change.cartelaId, {
      cartelaId: change.cartelaId,
      cartelaNumber: change.cartelaNumber || byCartelaId.get(change.cartelaId)?.cartelaNumber || 0,
      owner: resolvedOwner,
      status,
      expiresAt: change.expiresAt,
    });
    if (resolvedOwner === "ME") {
      myIds.add(change.cartelaId);
    }
  }

  return {
    ...prev,
    cartelas: [...byCartelaId.values()].sort((a, b) => a.cartelaNumber - b.cartelaNumber),
    myCartelaIds: [...myIds],
    registeredCartelasCount: registeredCartelasCount ?? prev.registeredCartelasCount,
  };
}

/**
 * Matches mobile `registrationRegDisplayCount`:
 * - Normal games display total registrations in the round (`registrationState` count or `session` count).
 * - Bonus, Big GOTD, Big Game, and Chain Game display the current player's own count.
 */
export function resolveRegDisplayCount(params: {
  session: Pick<
    GameSession,
    "category" | "isBonus" | "isBigGame" | "isChainGame" | "registeredCartelasCount" | "registeredCount"
  >;
  myRegisteredCount: number;
  registrationStateCount?: number | null;
}): number {
  const { session, myRegisteredCount, registrationStateCount } = params;
  const usesPersonalCount = Boolean(
    session.isBonus ||
      session.isBigGame ||
      session.isChainGame ||
      session.category === "BONUS" ||
      session.category === "BIG_GOTD" ||
      session.category === "BIG_GAME" ||
      session.category === "CHAIN_GAME",
  );
  if (usesPersonalCount) return myRegisteredCount;
  return registrationStateCount ?? session.registeredCartelasCount ?? session.registeredCount ?? 0;
}

/**
 * Prize shown in the info bar. Only Chain / Big Game have a real per-round prize.
 * For every other category the backend's `roundPrizeAmount` is a copy of `prizeAmount`
 * from fetch time that live purchase events don't update, so use the live pool.
 */
export function resolvePrizeDisplay(
  session: Pick<
    GameSession,
    | "category"
    | "isBigGame"
    | "isChainGame"
    | "roundIndex"
    | "currentRound"
    | "roundPrizes"
    | "roundPrizeAmount"
    | "fixedPrizeAmount"
    | "prizePool"
  >,
): number {
  const hasRoundPrizes =
    session.isBigGame ||
    session.isChainGame ||
    session.category === "BIG_GAME" ||
    session.category === "CHAIN_GAME";
  if (!hasRoundPrizes) return Number(session.prizePool ?? 0);
  const round = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  return Number(
    session.roundPrizes?.[round - 1] ??
      session.roundPrizeAmount ??
      session.fixedPrizeAmount ??
      session.prizePool ??
      0,
  );
}

export { TIME_CONFIG_DEFAULTS };
