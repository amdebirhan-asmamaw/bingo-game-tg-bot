import { apiClient } from "@/lib/http/api-client";
import type { CalledBall } from "./live-state-engine";
import type {
  BigGameSlotItem,
  CartelaReservationResult,
  ChainRoundResult,
  GameSession,
  GameSlotSummary,
  OperationsSnapshot,
  SessionRegistrationState,
} from "./games.types";

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const parsed = Number(v);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function normalizeSession(raw: Record<string, unknown> | null | undefined): GameSession | null {
  if (!raw) return null;
  const gameSlot = (raw.gameSlot as Record<string, unknown> | undefined) ?? undefined;
  const gameRule =
    (raw.gameRule as GameSession["gameRule"]) ??
    (gameSlot?.gameRule as GameSession["gameRule"]) ??
    null;

  const entryFee = toNum(raw.entryFee ?? gameSlot?.entryFee, 0);
  const prizeAmount = toNum(raw.prizeAmount ?? raw.prizePool, 0);
  const category = (raw.category ?? gameSlot?.category) as string | undefined;

  return {
    ...(raw as unknown as GameSession),
    entryFee,
    prizeAmount,
    prizePool: prizeAmount,
    fixedPrizeAmount:
      raw.fixedPrizeAmount != null ? toNum(raw.fixedPrizeAmount) : null,
    roundPrizeAmount:
      raw.roundPrizeAmount != null ? toNum(raw.roundPrizeAmount) : prizeAmount,
    registeredCartelasCount: toNum(
      raw.registeredCartelasCount ?? raw.registeredCount,
      0,
    ),
    registeredCount: toNum(raw.registeredCartelasCount ?? raw.registeredCount, 0),
    calledNumbersCount: toNum(raw.calledNumbersCount, 0),
    gameNumber:
      (raw.playCode as string) || (raw.gameNumber as string | number) || (raw.id as string)?.slice(-5),
    ruleType:
      (raw.ruleType as string) ||
      gameRule?.key ||
      "ONE_LINE",
    gameRule,
    category,
    isBigGame: Boolean(raw.isBigGame ?? category === "BIG_GAME"),
    isChainGame: Boolean(raw.isChainGame ?? category === "CHAIN_GAME"),
    isBonus: Boolean(raw.isBonus ?? category === "BONUS"),
  };
}

export const gamesApi = {
  async getCurrentOperations(): Promise<OperationsSnapshot> {
    const { data } = await apiClient.get<Record<string, unknown>>("/games/operations/current");
    const raw = data || {};
    const liveGame = normalizeSession(raw.liveGame as Record<string, unknown> | null);
    const checkingGame = normalizeSession(raw.checkingGame as Record<string, unknown> | null);
    const registrationOpenGame = normalizeSession(
      raw.registrationOpenGame as Record<string, unknown> | null,
    );
    const bigGame = normalizeSession(raw.bigGame as Record<string, unknown> | null);
    const rawSlots = Array.isArray(raw.nextSlots) ? raw.nextSlots : [];
    const nextSlots: GameSlotSummary[] = rawSlots.map((slotRaw) => {
      const s = slotRaw as Record<string, unknown>;
      return {
        ...(s as unknown as GameSlotSummary),
        entryFee: toNum(s.entryFee, 0),
        fixedPrizeAmount: s.fixedPrizeAmount != null ? toNum(s.fixedPrizeAmount) : null,
      };
    });

    return {
      liveGame,
      checkingGame,
      registrationOpenGame,
      bigGame,
      nextSlots,
      serverTime: raw.serverTime as string | undefined,
    };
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
      Array<Record<string, unknown>> | { items?: Array<Record<string, unknown>> }
    >(`/games/sessions/${encodeURIComponent(sessionId)}/called-numbers`);
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : [];
    return list.map((item, idx) => ({
      number: Number(item.number),
      letter: String(item.letter || ""),
      order: Number(item.callOrder ?? item.order ?? idx + 1),
      calledAt: item.calledAt as string | undefined,
    }));
  },

  async getRegistrationState(sessionId: string): Promise<SessionRegistrationState> {
    const { data } = await apiClient.get<SessionRegistrationState>(
      `/games/sessions/${encodeURIComponent(sessionId)}/registration-state`,
    );
    return data;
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

  async getChainRounds(sessionId: string): Promise<ChainRoundResult[]> {
    const { data } = await apiClient.get<ChainRoundResult[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/chain-rounds`,
    );
    return Array.isArray(data) ? data : [];
  },

  async getRoundWinners(sessionId: string): Promise<ChainRoundResult[]> {
    const { data } = await apiClient.get<ChainRoundResult[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/round-winners`,
    );
    return Array.isArray(data) ? data : [];
  },

  async getWinnerResults(sessionId: string): Promise<unknown[]> {
    const { data } = await apiClient.get<unknown[] | { winners?: unknown[] }>(
      `/games/sessions/${encodeURIComponent(sessionId)}/winner-results`,
    );
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.winners)) return data.winners;
    return [];
  },

  async getBigGameCurrent(): Promise<BigGameSlotItem[]> {
    const { data } = await apiClient.get<
      BigGameSlotItem[] | { slots?: BigGameSlotItem[]; slot?: GameSlotSummary; session?: GameSession }
    >("/games/big-game/current");
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.slots)) return data.slots;
    if (data?.slot) {
      return [{ slot: data.slot, session: data.session ?? null }];
    }
    return [];
  },

  async getBigGameRoundWinners(slotId: string): Promise<unknown[]> {
    const { data } = await apiClient.get<unknown[]>(
      `/games/slots/${encodeURIComponent(slotId)}/big-game/round-winners`,
    );
    return Array.isArray(data) ? data : [];
  },
};
