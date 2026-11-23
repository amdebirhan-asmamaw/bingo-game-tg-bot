import { apiClient } from "@/lib/http/api-client";
import { mapGameCartela } from "@/features/cartelas/cartelas.mappers";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import type { GameCartelaDto, ReservationDto } from "./contracts/backend.dto";
import type { CalledBall } from "./live-state-engine";
import {
  mapCalledNumbers,
  mapOperations,
  mapRegistrationState,
  mapReservation,
  mapSession,
  mapTimeConfig,
  mapWinnerResults,
} from "./games.mappers";
import type {
  BigGameSlotItem,
  CartelaReservationResult,
  ChainRoundResult,
  GameSession,
  GameSlotSummary,
  GameTimeConfig,
  OperationsSnapshot,
  SessionRegistrationState,
  SessionWinnerResult,
} from "./games.types";

const enc = encodeURIComponent;

/** Thin transport layer: every response is normalised by `games.mappers.ts`. */
export const gamesApi = {
  async getCurrentOperations(): Promise<OperationsSnapshot> {
    const { data } = await apiClient.get<unknown>("/games/operations/current");
    return mapOperations(data);
  },

  async getSession(sessionId: string): Promise<GameSession> {
    const { data } = await apiClient.get<unknown>(`/games/sessions/${enc(sessionId)}`);
    const session = mapSession(data);
    if (!session) throw new Error("Game session not found");
    return session;
  },

  async getTimeConfig(): Promise<GameTimeConfig> {
    const { data } = await apiClient.get<unknown>("/games/time-config");
    return mapTimeConfig(data);
  },

  async getCalledNumbers(sessionId: string): Promise<CalledBall[]> {
    const { data } = await apiClient.get<unknown>(`/games/sessions/${enc(sessionId)}/called-numbers`);
    return mapCalledNumbers(data);
  },

  async getRegistrationState(sessionId: string): Promise<SessionRegistrationState | null> {
    const { data } = await apiClient.get<unknown>(
      `/games/sessions/${enc(sessionId)}/registration-state`,
      { params: { view: "slim" } },
    );
    return mapRegistrationState(data);
  },

  async reserveCartela(
    sessionId: string,
    cartelaId: string,
    cartelaNumber?: number,
  ): Promise<CartelaReservationResult> {
    const { data } = await apiClient.post<ReservationDto>(
      `/games/sessions/${enc(sessionId)}/cartelas/${enc(cartelaId)}/reserve`,
      { preserveOtherReservations: false },
    );
    return mapReservation(data, cartelaNumber);
  },

  async confirmReservation(reservationId: string): Promise<Cartela | null> {
    const { data } = await apiClient.post<GameCartelaDto | null>(
      `/games/reservations/${enc(reservationId)}/confirm`,
      {},
    );
    return data && typeof data.id === "string" && data.cartela ? mapGameCartela(data) : null;
  },

  async cancelReservation(reservationId: string): Promise<void> {
    await apiClient.post(`/games/reservations/${enc(reservationId)}/cancel`, {});
  },

  async getChainRounds(sessionId: string): Promise<ChainRoundResult[]> {
    const { data } = await apiClient.get<ChainRoundResult[]>(
      `/games/sessions/${enc(sessionId)}/chain-rounds`,
    );
    return Array.isArray(data) ? data : [];
  },

  async getWinnerResults(sessionId: string): Promise<SessionWinnerResult[]> {
    const { data } = await apiClient.get<unknown>(`/games/sessions/${enc(sessionId)}/winner-results`);
    return mapWinnerResults(data);
  },

  async getBigGameCurrent(): Promise<BigGameSlotItem[]> {
    const { data } = await apiClient.get<
      BigGameSlotItem[] | { slots?: BigGameSlotItem[]; slot?: GameSlotSummary; session?: unknown }
    >("/games/big-game/current");
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.slots)) return data.slots;
    if (data?.slot) return [{ slot: data.slot, session: mapSession(data.session) }];
    return [];
  },
};
