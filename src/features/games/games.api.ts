import { apiClient } from "@/lib/http/api-client";
import { serverClock, type CalledBall } from "./live-state-engine";
import type {
  AppDisplayConfig,
  BigGameCurrentSnapshot,
  BulkReservationResult,
  CartelaReservationResult,
  ChainRoundResult,
  ChainRoundsResponse,
  CompletedPatternProof,
  GameSession,
  GameSlotSummary,
  GameTimingConfig,
  OperationsSnapshot,
  RegistrationCartelaSummaryItem,
  RoundWinnerHistoryItem,
  SessionRegistrationState,
  SessionWinnerResult,
} from "./games.types";

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function buildMatrixFromColumns(raw: Record<string, unknown>): number[][] | undefined {
  const b = Array.isArray(raw.b) ? (raw.b as number[]) : null;
  const i = Array.isArray(raw.i) ? (raw.i as number[]) : null;
  const n = Array.isArray(raw.n) ? (raw.n as (number | null)[]) : null;
  const g = Array.isArray(raw.g) ? (raw.g as number[]) : null;
  const o = Array.isArray(raw.o) ? (raw.o as number[]) : null;
  if (b && i && n && g && o) {
    return [
      b.map(Number),
      i.map(Number),
      n.map((val, idx) => (idx === 2 || val == null ? 0 : Number(val))),
      g.map(Number),
      o.map(Number),
    ];
  }
  if (Array.isArray(raw.matrix) && raw.matrix.length === 5) {
    return raw.matrix as number[][];
  }
  return undefined;
}

export function normalizeWinnerResult(rawInput: unknown): SessionWinnerResult {
  const raw = (rawInput ?? {}) as Record<string, unknown>;
  const rawPatterns = Array.isArray(raw.completedPatterns) ? raw.completedPatterns : [];
  const completedPatterns: CompletedPatternProof[] = rawPatterns.map((pRaw) => {
    const p = (pRaw ?? {}) as Record<string, unknown>;
    const rawCells = Array.isArray(p.cellIndexes)
      ? p.cellIndexes
      : Array.isArray(p.cellIndices)
        ? p.cellIndices
        : [];
    return {
      key: typeof p.key === "string" ? p.key : undefined,
      name: typeof p.name === "string" ? p.name : undefined,
      cellIndexes: rawCells.map(Number).filter(Number.isFinite),
    };
  });

  const highlightCells = Array.isArray(raw.highlightCellIndexes)
    ? (raw.highlightCellIndexes as unknown[]).map(Number).filter(Number.isFinite)
    : Array.isArray(raw.winningIndices)
      ? (raw.winningIndices as unknown[]).map(Number).filter(Number.isFinite)
      : Array.from(new Set(completedPatterns.flatMap((p) => p.cellIndexes)));

  const isMine =
    typeof raw.isMine === "boolean"
      ? raw.isMine
      : raw.owner === "ME";

  const phoneNumber = typeof raw.phoneNumber === "string" ? raw.phoneNumber : null;
  const cartelaNumber = toNum(raw.cartelaNumber ?? (raw.cartela as Record<string, unknown> | undefined)?.number, 0);
  const winnerName =
    (typeof raw.winnerName === "string" && raw.winnerName) ||
    (typeof raw.fullName === "string" && raw.fullName) ||
    (isMine ? "You" : phoneNumber || `Cartela #${cartelaNumber}`);

  return {
    gameCartelaId: String(raw.gameCartelaId ?? raw.id ?? ""),
    cartelaId: raw.cartelaId ? String(raw.cartelaId) : undefined,
    cartelaNumber,
    winnerName,
    isMine,
    phoneNumber,
    amount: toNum(raw.amount ?? raw.prizeAmount, 0),
    matrix: buildMatrixFromColumns(raw),
    completedPatterns,
    winningIndices: highlightCells,
    winningBallCellIndex:
      typeof raw.winningBallCellIndex === "number" ? raw.winningBallCellIndex : null,
    lastCalledNumber:
      raw.lastCalledNumber != null ? toNum(raw.lastCalledNumber) : null,
    lastCalledLetter:
      typeof raw.lastCalledLetter === "string" ? raw.lastCalledLetter : null,
  };
}

export function normalizeChainRound(rawInput: unknown): ChainRoundResult {
  const raw = (rawInput ?? {}) as Record<string, unknown>;
  const gameRuleObj = (raw.gameRule as { id?: string; key?: string; name?: string } | null | undefined) ?? null;
  const gameRuleKey = (raw.gameRuleKey as string | null | undefined) ?? gameRuleObj?.key ?? null;
  const gameRuleName = (raw.gameRuleName as string | null | undefined) ?? gameRuleObj?.name ?? null;
  const state = String(raw.state ?? raw.outcome ?? "PENDING");
  const rawWinners = Array.isArray(raw.winners) ? raw.winners : [];
  return {
    id: raw.id ? String(raw.id) : undefined,
    roundIndex: toNum(raw.roundIndex, 1),
    gameRuleId: raw.gameRuleId ? String(raw.gameRuleId) : null,
    gameRuleKey,
    gameRuleName,
    gameRule: gameRuleObj ?? (gameRuleKey ? { key: gameRuleKey, name: gameRuleName ?? undefined } : null),
    prizeAmount: toNum(raw.prizeAmount, 0),
    paidAmount: raw.paidAmount != null ? toNum(raw.paidAmount) : undefined,
    state,
    outcome: state,
    winningBallLetter: (raw.winningBallLetter as string | null | undefined) ?? null,
    winningBallNumber: raw.winningBallNumber != null ? toNum(raw.winningBallNumber) : null,
    finalizedAt: (raw.finalizedAt as string | null | undefined) ?? null,
    winners: rawWinners.map((wRaw) => {
      const w = (wRaw ?? {}) as Record<string, unknown>;
      return {
        id: w.id ? String(w.id) : undefined,
        gameCartelaId: w.gameCartelaId ? String(w.gameCartelaId) : undefined,
        cartelaNumber: toNum(w.cartelaNumber, 0),
        amount: toNum(w.amount, 0),
        isMine: typeof w.isMine === "boolean" ? w.isMine : w.owner === "ME",
        phoneNumber: typeof w.phoneNumber === "string" ? w.phoneNumber : null,
      };
    }),
  };
}

export function normalizeSlotSummary(slotRaw: Record<string, unknown>): GameSlotSummary {
  const latestRaw = (slotRaw.latestSession as Record<string, unknown> | null | undefined) ?? null;
  return {
    ...(slotRaw as unknown as GameSlotSummary),
    id: String(slotRaw.id ?? slotRaw.slotId ?? ""),
    entryFee: toNum(slotRaw.entryFee, 0),
    fixedPrizeAmount:
      slotRaw.fixedPrizeAmount != null ? toNum(slotRaw.fixedPrizeAmount) : null,
    latestSession: latestRaw ? normalizeSession(latestRaw) : null,
  };
}

export function normalizeSession(raw: Record<string, unknown> | null | undefined): GameSession | null {
  if (!raw) return null;
  const gameSlot = (raw.gameSlot as Record<string, unknown> | undefined) ?? undefined;
  const gameRule =
    (raw.gameRule as GameSession["gameRule"]) ??
    (gameSlot?.gameRule as GameSession["gameRule"]) ??
    null;

  const entryFee = toNum(raw.entryFee ?? gameSlot?.entryFee, 0);
  const prizeAmount = toNum(raw.prizeAmount ?? raw.prizePool, 0);
  const category = String(raw.category ?? gameSlot?.category ?? "NORMAL");
  const resolvedId = String(raw.id ?? raw.sessionId ?? "");
  const resolvedSlotId = (raw.gameSlotId ?? raw.slotId ?? gameSlot?.id) as string | undefined;

  const rawRoundResults = Array.isArray(raw.roundResults)
    ? raw.roundResults.map(normalizeChainRound)
    : undefined;

  return {
    ...(raw as unknown as GameSession),
    id: resolvedId,
    gameSlotId: resolvedSlotId,
    slotId: resolvedSlotId,
    entryFee,
    prizeAmount,
    prizePool: prizeAmount,
    fixedPrizeAmount:
      raw.fixedPrizeAmount != null
        ? toNum(raw.fixedPrizeAmount)
        : gameSlot?.fixedPrizeAmount != null
          ? toNum(gameSlot.fixedPrizeAmount)
          : null,
    roundPrizeAmount:
      raw.roundPrizeAmount != null ? toNum(raw.roundPrizeAmount) : prizeAmount,
    registeredCartelasCount: toNum(
      raw.registeredCartelasCount ?? raw.registeredCount,
      0,
    ),
    registeredCount: toNum(raw.registeredCartelasCount ?? raw.registeredCount, 0),
    calledNumbersCount: toNum(raw.calledNumbersCount, 0),
    gameNumber:
      (raw.playCode as string) ||
      (raw.gameNumber as string | number) ||
      resolvedId.slice(-5),
    ruleType:
      (raw.ruleType as string) ||
      gameRule?.key ||
      "ONE_LINE",
    gameRule,
    gameSlot: gameSlot ? normalizeSlotSummary(gameSlot) : null,
    category,
    isBigGame: Boolean(raw.isBigGame ?? category === "BIG_GAME"),
    isChainGame: Boolean(raw.isChainGame ?? category === "CHAIN_GAME"),
    isBonus: Boolean(raw.isBonus ?? category === "BONUS"),
    isBigGotd: Boolean(raw.isBigGotd ?? category === "BIG_GOTD"),
    isAutomaticRule:
      typeof raw.isAutomaticRule === "boolean"
        ? raw.isAutomaticRule
        : typeof gameRule?.isAutomatic === "boolean"
          ? gameRule.isAutomatic
          : true,
    roundResults: rawRoundResults,
  };
}

export const DEFAULT_TIMING_CONFIG: GameTimingConfig = {
  cartelaHoldSeconds: 10,
  bulkSelectionHoldSeconds: 120,
  winnerWindowSeconds: 10,
  finishedResultDisplaySeconds: 15,
  winningPatternDisplaySeconds: 12,
  preparingDisplayMaxSeconds: 8,
  missedNumberAnimationMs: 350,
  missedNumberStaggerMaxBalls: 6,
  refetchDebounceMs: 750,
};

export function normalizeOperationsResponse(rawInput: Record<string, unknown> | null | undefined): OperationsSnapshot {
  const raw = rawInput || {};
  const serverTime = (raw.timestamp ?? raw.serverTime) as string | undefined;
  if (serverTime) {
    serverClock.syncWithServer(serverTime);
  }

  const liveGame = normalizeSession(raw.liveGame as Record<string, unknown> | null);
  const checkingGame = normalizeSession(raw.checkingGame as Record<string, unknown> | null);
  const registrationOpenGame = normalizeSession(
    raw.registrationOpenGame as Record<string, unknown> | null,
  );
  const bigGameLiveElsewhere = normalizeSession(
    (raw.bigGameLiveElsewhere ?? raw.bigGame) as Record<string, unknown> | null,
  );
  const bigGameNextRegistration = normalizeSession(
    raw.bigGameNextRegistration as Record<string, unknown> | null,
  );

  // Backend returns `queue` (array of slot/session summaries)
  const rawSlots = Array.isArray(raw.queue)
    ? raw.queue
    : Array.isArray(raw.nextSlots)
      ? raw.nextSlots
      : [];
  const nextSlots: GameSlotSummary[] = rawSlots.map((slotRaw) =>
    normalizeSlotSummary(slotRaw as Record<string, unknown>),
  );

  return {
    liveGame,
    checkingGame,
    registrationOpenGame,
    bigGame: bigGameLiveElsewhere ?? bigGameNextRegistration ?? null,
    bigGameLiveElsewhere,
    bigGameNextRegistration,
    nextSlots,
    operationsState: typeof raw.operationsState === "string" ? raw.operationsState : undefined,
    operationsVersion:
      typeof raw.operationsVersion === "number" ? raw.operationsVersion : undefined,
    serverTime,
  };
}

export function normalizeBigGameCurrent(rawInput: unknown): BigGameCurrentSnapshot | null {
  if (!rawInput || typeof rawInput !== "object") return null;
  const raw = rawInput as Record<string, unknown>;
  if (!raw.id && !raw.sessionId && !raw.gameSlot && !raw.slot) return null;

  const session = normalizeSession(raw);
  if (!session || !session.id) return null;

  const slotRaw =
    (raw.gameSlot as Record<string, unknown> | undefined) ??
    (raw.slot as Record<string, unknown> | undefined);
  const slot: GameSlotSummary = slotRaw
    ? normalizeSlotSummary(slotRaw)
    : {
        id: session.gameSlotId || session.id,
        name: "Big Game",
        category: "BIG_GAME",
        entryFee: session.entryFee,
        fixedPrizeAmount: session.fixedPrizeAmount ?? session.prizePool,
        status: session.status,
        scheduledStartAt: session.scheduledStartAt,
        registrationOpensAt: session.registrationOpensAt,
        registrationOpen: session.registrationOpen,
        gameRule: session.gameRule,
      };

  const prevRaw = raw.previousRound as Record<string, unknown> | null | undefined;
  const previousRound = prevRaw
    ? {
        sessionId: String(prevRaw.sessionId ?? prevRaw.id ?? ""),
        roundNumber: prevRaw.roundNumber != null ? toNum(prevRaw.roundNumber) : undefined,
        playCode: (prevRaw.playCode as string | null | undefined) ?? null,
        finishedAt: (prevRaw.finishedAt as string | null | undefined) ?? null,
        prizeAmount: toNum(prevRaw.prizeAmount ?? prevRaw.fixedPrizeAmount, 0),
        winnerResults: Array.isArray(prevRaw.winnerResults)
          ? prevRaw.winnerResults.map(normalizeWinnerResult)
          : [],
      }
    : null;

  const finishedRaw = Array.isArray(raw.finishedRounds) ? raw.finishedRounds : [];
  const finishedRounds: RoundWinnerHistoryItem[] = finishedRaw.map((itemRaw, idx) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    return {
      roundIndex: toNum(item.roundIndex ?? item.roundNumber, idx + 1),
      sessionId: item.sessionId ? String(item.sessionId) : undefined,
      gameRuleKey: (item.gameRuleKey as string | null | undefined) ?? null,
      gameRuleName: (item.gameRuleName as string | null | undefined) ?? null,
      prizeAmount: toNum(item.prizeAmount, 0),
      state: typeof item.state === "string" ? item.state : undefined,
      finalizedAt: (item.finalizedAt as string | null | undefined) ?? null,
      winners: Array.isArray(item.winnerResults)
        ? item.winnerResults.map(normalizeWinnerResult)
        : Array.isArray(item.winners)
          ? item.winners.map(normalizeWinnerResult)
          : [],
    };
  });

  return {
    session,
    slot,
    heldWaitingForLiveSlot: Boolean(raw.heldWaitingForLiveSlot),
    blockingLiveGame: normalizeSession(raw.blockingLiveGame as Record<string, unknown> | null),
    previousRound,
    finishedRounds,
    nextRoundRegistration: normalizeSession(
      raw.nextRoundRegistration as Record<string, unknown> | null,
    ),
    bigGameTicketBalance:
      raw.bigGameTicketBalance != null ? toNum(raw.bigGameTicketBalance) : undefined,
  };
}

export function normalizeRegistrationState(
  sessionId: string,
  rawInput: unknown,
): SessionRegistrationState {
  const raw = (rawInput ?? {}) as Record<string, unknown>;
  const rawRegistered = Array.isArray(raw.registeredCartelasSummary)
    ? raw.registeredCartelasSummary
    : Array.isArray(raw.registeredCartelas)
      ? raw.registeredCartelas
      : [];
  const rawReserved = Array.isArray(raw.reservedCartelasSummary)
    ? raw.reservedCartelasSummary
    : Array.isArray(raw.reservedCartelas)
      ? raw.reservedCartelas
      : [];

  const myIds = new Set<string>(
    Array.isArray(raw.myCartelaIds) ? (raw.myCartelaIds as unknown[]).map(String) : [],
  );

  const registeredCartelasSummary: RegistrationCartelaSummaryItem[] = rawRegistered.map((itemRaw) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    const cartelaId = String(item.cartelaId ?? item.id ?? "");
    const isMine =
      item.owner === "ME" ||
      item.isMine === true ||
      myIds.has(cartelaId);
    return {
      cartelaId,
      cartelaNumber: toNum(item.cartelaNumber ?? item.number, 0),
      owner: isMine ? "ME" : "OTHER",
      status: typeof item.status === "string" ? item.status : undefined,
      paymentSource: typeof item.paymentSource === "string" ? item.paymentSource : null,
    };
  });

  const reservedCartelasSummary: RegistrationCartelaSummaryItem[] = rawReserved.map((itemRaw) => {
    const item = (itemRaw ?? {}) as Record<string, unknown>;
    const cartelaId = String(item.cartelaId ?? item.id ?? "");
    const isMine =
      item.owner === "RESERVED_ME" ||
      item.isMine === true;
    return {
      cartelaId,
      cartelaNumber: toNum(item.cartelaNumber ?? item.number, 0),
      owner: isMine ? "RESERVED_ME" : "RESERVED_OTHER",
      expiresAt: typeof item.expiresAt === "string" ? item.expiresAt : null,
    };
  });

  const registeredCartelaIds = Array.isArray(raw.registeredCartelaIds)
    ? (raw.registeredCartelaIds as unknown[]).map(String)
    : registeredCartelasSummary.map((r) => r.cartelaId);

  return {
    sessionId: String(raw.sessionId ?? sessionId),
    registeredCartelaIds,
    myCartelaIds: Array.from(myIds),
    registeredCartelasSummary,
    reservedCartelasSummary,
    maxCartelasPerPlayer:
      raw.maxCartelasPerPlayer != null ? toNum(raw.maxCartelasPerPlayer) : undefined,
    remainingFreeCartelas:
      raw.remainingFreeCartelas != null ? toNum(raw.remainingFreeCartelas) : null,
    registeredCartelasCount:
      raw.registeredCartelasCount != null
        ? toNum(raw.registeredCartelasCount)
        : registeredCartelasSummary.length,
    reservedCartelasCount:
      raw.reservedCartelasCount != null
        ? toNum(raw.reservedCartelasCount)
        : reservedCartelasSummary.length,
  };
}

export const gamesApi = {
  async getTimeConfig(): Promise<GameTimingConfig> {
    const { data } = await apiClient.get<Record<string, unknown>>("/games/time-config");
    const raw = data || {};
    if (typeof raw.serverNow === "string") {
      serverClock.syncWithServer(raw.serverNow);
    }
    return {
      cartelaHoldSeconds: toNum(raw.cartelaHoldSeconds, DEFAULT_TIMING_CONFIG.cartelaHoldSeconds),
      bulkSelectionHoldSeconds: toNum(
        raw.bulkSelectionHoldSeconds,
        DEFAULT_TIMING_CONFIG.bulkSelectionHoldSeconds,
      ),
      winnerWindowSeconds: toNum(raw.winnerWindowSeconds, DEFAULT_TIMING_CONFIG.winnerWindowSeconds),
      finishedResultDisplaySeconds: toNum(
        raw.finishedResultDisplaySeconds,
        DEFAULT_TIMING_CONFIG.finishedResultDisplaySeconds,
      ),
      winningPatternDisplaySeconds: toNum(
        raw.winningPatternDisplaySeconds,
        DEFAULT_TIMING_CONFIG.winningPatternDisplaySeconds,
      ),
      preparingDisplayMaxSeconds: toNum(
        raw.preparingDisplayMaxSeconds,
        DEFAULT_TIMING_CONFIG.preparingDisplayMaxSeconds,
      ),
      missedNumberAnimationMs: toNum(
        raw.missedNumberAnimationMs,
        DEFAULT_TIMING_CONFIG.missedNumberAnimationMs,
      ),
      missedNumberStaggerMaxBalls: toNum(
        raw.missedNumberStaggerMaxBalls,
        DEFAULT_TIMING_CONFIG.missedNumberStaggerMaxBalls,
      ),
      refetchDebounceMs: toNum(
        raw.flutterRefetchDebounceMs ?? raw.refetchDebounceMs,
        DEFAULT_TIMING_CONFIG.refetchDebounceMs,
      ),
      serverNow: typeof raw.serverNow === "string" ? raw.serverNow : undefined,
    };
  },

  async getDisplayConfig(): Promise<AppDisplayConfig> {
    const { data } = await apiClient.get<Record<string, unknown>>("/games/display-config");
    const raw = data || {};
    return {
      bigGamePromotionCardEnabled: Boolean(raw.bigGamePromotionCardEnabled ?? true),
      winnerPhoneDisplayMode:
        typeof raw.winnerPhoneDisplayMode === "string" ? raw.winnerPhoneDisplayMode : undefined,
    };
  },

  async getCurrentOperations(): Promise<OperationsSnapshot> {
    const { data } = await apiClient.get<Record<string, unknown>>("/games/operations/current");
    return normalizeOperationsResponse(data);
  },

  async getSession(sessionId: string): Promise<GameSession> {
    const { data } = await apiClient.get<Record<string, unknown>>(
      `/games/sessions/${encodeURIComponent(sessionId)}`,
    );
    const normalized = normalizeSession(data);
    if (!normalized) {
      throw new Error("Game session not found");
    }
    return normalized;
  },

  async getCalledNumbers(sessionId: string): Promise<CalledBall[]> {
    const { data } = await apiClient.get<
      | Array<Record<string, unknown>>
      | { calledNumbers?: Array<Record<string, unknown>>; items?: Array<Record<string, unknown>> }
    >(`/games/sessions/${encodeURIComponent(sessionId)}/called-numbers`);
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.calledNumbers)
        ? data.calledNumbers
        : Array.isArray(data?.items)
          ? data.items
          : [];
    return list.map((item, idx) => ({
      number: Number(item.number),
      letter: String(item.letter || ""),
      order: Number(item.order ?? item.callOrder ?? idx + 1),
      calledAt: (item.createdAt ?? item.calledAt) as string | undefined,
    }));
  },

  async getRegistrationState(sessionId: string): Promise<SessionRegistrationState> {
    const { data } = await apiClient.get<Record<string, unknown>>(
      `/games/sessions/${encodeURIComponent(sessionId)}/registration-state`,
      { params: { view: "slim" } },
    );
    return normalizeRegistrationState(sessionId, data);
  },

  async reserveCartela(
    sessionId: string,
    cartelaId: string,
    preserveOtherReservations = false,
  ): Promise<CartelaReservationResult> {
    const { data } = await apiClient.post<CartelaReservationResult>(
      `/games/sessions/${encodeURIComponent(sessionId)}/cartelas/${encodeURIComponent(cartelaId)}/reserve`,
      { preserveOtherReservations },
    );
    return data;
  },

  async reserveSlotCartela(
    slotId: string,
    cartelaId: string,
    preserveOtherReservations = false,
  ): Promise<CartelaReservationResult> {
    const { data } = await apiClient.post<CartelaReservationResult>(
      `/games/slots/${encodeURIComponent(slotId)}/cartelas/${encodeURIComponent(cartelaId)}/reserve`,
      { preserveOtherReservations },
    );
    return data;
  },

  async reserveCartelasBulk(
    sessionId: string,
    cartelaIds: string[],
  ): Promise<BulkReservationResult> {
    const { data } = await apiClient.post<BulkReservationResult>(
      `/games/sessions/${encodeURIComponent(sessionId)}/reserve-cartelas-bulk`,
      { cartelaIds },
    );
    return data || { reservations: [] };
  },

  async reserveSlotCartelasBulk(
    slotId: string,
    cartelaIds: string[],
  ): Promise<BulkReservationResult> {
    const { data } = await apiClient.post<BulkReservationResult>(
      `/games/slots/${encodeURIComponent(slotId)}/reserve-cartelas-bulk`,
      { cartelaIds },
    );
    return data || { reservations: [] };
  },

  async confirmReservation(reservationId: string): Promise<{ success?: boolean }> {
    const { data } = await apiClient.post<{ success?: boolean }>(
      `/games/reservations/${encodeURIComponent(reservationId)}/confirm`,
      {},
    );
    return data || { success: true };
  },

  async cancelReservation(reservationId: string): Promise<{ success?: boolean }> {
    const { data } = await apiClient.post<{ success?: boolean }>(
      `/games/reservations/${encodeURIComponent(reservationId)}/cancel`,
      {},
    );
    return data || { success: true };
  },

  async getChainRounds(sessionId: string): Promise<ChainRoundsResponse> {
    const { data } = await apiClient.get<Record<string, unknown> | unknown[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/chain-rounds`,
    );
    if (Array.isArray(data)) {
      const rounds = data.map(normalizeChainRound);
      return {
        sessionId,
        roundCount: rounds.length,
        currentRound: 1,
        totalPrizeAmount: 0,
        currentRoundPrizeAmount: 0,
        rounds,
      };
    }
    const raw = data || {};
    const rounds = Array.isArray(raw.rounds) ? raw.rounds.map(normalizeChainRound) : [];
    return {
      sessionId: String(raw.sessionId ?? sessionId),
      roundCount: toNum(raw.roundCount, rounds.length || 1),
      currentRound: toNum(raw.currentRound, 1),
      roundPausedUntil: (raw.roundPausedUntil as string | null | undefined) ?? null,
      totalPrizeAmount: toNum(raw.totalPrizeAmount, 0),
      currentRoundPrizeAmount: toNum(raw.currentRoundPrizeAmount, 0),
      rounds,
    };
  },

  async getRoundWinners(sessionId: string): Promise<RoundWinnerHistoryItem[]> {
    const { data } = await apiClient.get<{ rounds?: unknown[] } | unknown[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/round-winners`,
    );
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.rounds)
        ? data.rounds
        : [];
    return list.map((itemRaw, idx) => {
      const item = (itemRaw ?? {}) as Record<string, unknown>;
      return {
        roundIndex: toNum(item.roundIndex, idx + 1),
        sessionId: item.sessionId ? String(item.sessionId) : sessionId,
        gameRuleKey: (item.gameRuleKey as string | null | undefined) ?? null,
        gameRuleName: (item.gameRuleName as string | null | undefined) ?? null,
        prizeAmount: toNum(item.prizeAmount, 0),
        state: typeof item.state === "string" ? item.state : undefined,
        finalizedAt: (item.finalizedAt as string | null | undefined) ?? null,
        winners: Array.isArray(item.winners)
          ? item.winners.map(normalizeWinnerResult)
          : Array.isArray(item.winnerResults)
            ? item.winnerResults.map(normalizeWinnerResult)
            : [],
      };
    });
  },

  async getWinnerResults(sessionId: string): Promise<SessionWinnerResult[]> {
    const { data } = await apiClient.get<
      unknown[] | { winnerResults?: unknown[]; winners?: unknown[] }
    >(`/games/sessions/${encodeURIComponent(sessionId)}/winner-results`);
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.winnerResults)
        ? data.winnerResults
        : Array.isArray(data?.winners)
          ? data.winners
          : [];
    return list.map(normalizeWinnerResult);
  },

  async getBigGameCurrent(): Promise<BigGameCurrentSnapshot | null> {
    const { data } = await apiClient.get<unknown>("/games/big-game/current");
    return normalizeBigGameCurrent(data);
  },

  async getBigGameRoundWinners(slotId: string): Promise<RoundWinnerHistoryItem[]> {
    const { data } = await apiClient.get<{ rounds?: unknown[] } | unknown[]>(
      `/games/slots/${encodeURIComponent(slotId)}/big-game/round-winners`,
    );
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.rounds)
        ? data.rounds
        : [];
    return list.map((itemRaw, idx) => {
      const item = (itemRaw ?? {}) as Record<string, unknown>;
      return {
        roundIndex: toNum(item.roundIndex ?? item.roundNumber, idx + 1),
        sessionId: item.sessionId ? String(item.sessionId) : undefined,
        gameRuleKey: (item.gameRuleKey as string | null | undefined) ?? null,
        gameRuleName: (item.gameRuleName as string | null | undefined) ?? null,
        prizeAmount: toNum(item.prizeAmount, 0),
        state: typeof item.state === "string" ? item.state : undefined,
        finalizedAt: (item.finalizedAt as string | null | undefined) ?? null,
        winners: Array.isArray(item.winnerResults)
          ? item.winnerResults.map(normalizeWinnerResult)
          : Array.isArray(item.winners)
            ? item.winners.map(normalizeWinnerResult)
            : [],
      };
    });
  },
};
