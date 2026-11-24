import { appConfig } from "@/config/app-config";
import { apiClient } from "@/lib/http/api-client";
import { mapGameCartela } from "@/features/cartelas/cartelas.mappers";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import type { GameCartelaDto, ReservationDto } from "./contracts/backend.dto";
import type { CalledBall } from "./live-state-engine";
import {
  mapBigGameCurrent,
  mapBigGameSlotRoundWinners,
  mapCalledNumbers,
  mapChainRoundPlan,
  mapChainSessionRoundWinners,
  mapDisplayConfig,
  mapOperations,
  mapRegistrationState,
  mapReservation,
  mapSession,
  mapTimeConfig,
  mapWinnerResults,
} from "./games.mappers";
import type {
  AppDisplayConfig,
  BigGameCurrentState,
  BigGameSlotRoundWinners,
  CartelaReservationResult,
  ChainRoundResult,
  ChainSessionRoundWinners,
  GameSession,
  GameTimeConfig,
  OperationsSnapshot,
  SessionRegistrationState,
  SessionWinnerResult,
} from "./games.types";

const enc = encodeURIComponent;

/** Thin transport layer: every response is normalised by `games.mappers.ts`. */
const DIRECT_CALLED_NUMBERS_TIMEOUT_MS = 3_000;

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
    // Public endpoint: hit the backend directly (one hop instead of BFF -> backend).
    // A "simple" CORS GET (no custom headers / credentials) skips the preflight.
    try {
      const res = await fetch(`${appConfig.apiUrl}/games/sessions/${enc(sessionId)}/called-numbers`, {
        cache: "no-store",
        signal: AbortSignal.timeout(DIRECT_CALLED_NUMBERS_TIMEOUT_MS),
      });
      if (res.ok) {
        const raw = (await res.json()) as unknown;
        const envelope = raw as { success?: unknown; data?: unknown } | null;
        return mapCalledNumbers(envelope && envelope.success === true && "data" in envelope ? envelope.data : raw);
      }
    } catch {
      // CORS / network / timeout: fall through to the BFF.
    }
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
    slotId?: string | null,
  ): Promise<CartelaReservationResult> {
    const path = slotId
      ? `/games/slots/${enc(slotId)}/cartelas/${enc(cartelaId)}/reserve`
      : `/games/sessions/${enc(sessionId)}/cartelas/${enc(cartelaId)}/reserve`;
    const { data } = await apiClient.post<ReservationDto>(path, {
      preserveOtherReservations: false,
    });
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
    const { data } = await apiClient.get<unknown>(
      `/games/sessions/${enc(sessionId)}/chain-rounds`,
    );
    return mapChainRoundPlan(data);
  },

  async getChainRoundWinners(sessionId: string): Promise<ChainSessionRoundWinners | null> {
    const { data } = await apiClient.get<unknown>(
      `/games/sessions/${enc(sessionId)}/round-winners`,
    );
    return mapChainSessionRoundWinners(data);
  },

  async getWinnerResults(sessionId: string): Promise<SessionWinnerResult[]> {
    const { data } = await apiClient.get<unknown>(`/games/sessions/${enc(sessionId)}/winner-results`);
    return mapWinnerResults(data);
  },

  async getDisplayConfig(): Promise<AppDisplayConfig> {
    const { data } = await apiClient.get<unknown>("/games/display-config");
    return mapDisplayConfig(data);
  },

  async getBigGameCurrent(): Promise<BigGameCurrentState | null> {
    const { data } = await apiClient.get<unknown>("/games/big-game/current");
    return mapBigGameCurrent(data);
  },

  async getBigGameSlotRoundWinners(slotId: string): Promise<BigGameSlotRoundWinners | null> {
    const { data } = await apiClient.get<unknown>(
      `/games/slots/${enc(slotId)}/big-game/round-winners`,
    );
    return mapBigGameSlotRoundWinners(data);
  },
};
