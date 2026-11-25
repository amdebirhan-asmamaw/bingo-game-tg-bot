import { apiClient } from "@/lib/http/api-client";
import type {
  BulkRegisterResponseDto,
  BulkReserveResponseDto,
  CartelaBoardDto,
  GameCartelaDto,
} from "@/features/games/contracts/backend.dto";
import { mapReservation } from "@/features/games/games.mappers";
import type { BulkReservationResult } from "@/features/games/games.types";
import { mapBoard, mapCatalog, mapGameCartela, mapGameCartelas } from "./cartelas.mappers";
import type { BulkRegistrationResult, Cartela, CartelaCatalogItem } from "./cartelas.types";

/**
 * Backend accepts MONEY_WALLET or BIG_GAME_TICKET; bonus cartelas are spent
 * automatically before money (registration-payment.util.ts).
 */
export type RegistrationPaymentSource = "MONEY_WALLET" | "BIG_GAME_TICKET";

const enc = encodeURIComponent;

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `reg-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/** Bulk registrations are chunked server-side and can take a while. */
const BULK_TIMEOUT_MS = 60_000;

export const cartelasApi = {
  async getMyCartelas(sessionId: string): Promise<Cartela[]> {
    const { data } = await apiClient.get<unknown>(`/games/sessions/${enc(sessionId)}/my-cartelas`);
    return mapGameCartelas(data);
  },

  /** Full catalog (numbers only). Boards are loaded per card via `getBoard`. */
  async getCatalog(): Promise<CartelaCatalogItem[]> {
    const { data } = await apiClient.get<unknown>("/cartelas");
    return mapCatalog(data);
  },

  async getBoard(cartelaId: string, sessionId?: string): Promise<{ cartelaNumber: number; matrix: number[][] }> {
    const { data } = await apiClient.get<CartelaBoardDto>(`/cartelas/${enc(cartelaId)}/board`, {
      params: { sessionId },
    });
    return mapBoard(data);
  },

  async registerCartela(
    sessionId: string,
    cartelaId: string,
    paymentSource: RegistrationPaymentSource = "MONEY_WALLET",
    slotId?: string | null,
  ): Promise<Cartela> {
    const path = slotId
      ? `/games/slots/${enc(slotId)}/register-cartela`
      : `/games/sessions/${enc(sessionId)}/register-cartela`;
    const { data } = await apiClient.post<GameCartelaDto>(
      path,
      { cartelaId, paymentSource },
      { headers: { "Idempotency-Key": idempotencyKey() } },
    );
    return mapGameCartela(data);
  },

  async registerBulk(
    slotId: string,
    cartelas: Array<{ cartelaId: string; cartelaNumber: number }>,
    paymentSource: RegistrationPaymentSource = "MONEY_WALLET",
  ): Promise<BulkRegistrationResult> {
    const { data } = await apiClient.post<BulkRegisterResponseDto>(
      `/games/slots/${enc(slotId)}/register-cartelas-bulk`,
      { cartelas, paymentSource },
      { headers: { "Idempotency-Key": idempotencyKey() }, timeoutMs: BULK_TIMEOUT_MS },
    );
    return {
      registered: mapGameCartelas(data?.successes),
      failures: Array.isArray(data?.failures) ? data.failures : [],
      myCartelas: Array.isArray(data?.myCartelas) ? mapGameCartelas(data.myCartelas) : null,
    };
  },

  async reserveBulkBySlot(
    slotId: string,
    cartelaIds: string[],
    numberById?: ReadonlyMap<string, number>,
  ): Promise<BulkReservationResult> {
    const { data } = await apiClient.post<BulkReserveResponseDto>(
      `/games/slots/${enc(slotId)}/reserve-cartelas-bulk`,
      { cartelaIds },
      { timeoutMs: BULK_TIMEOUT_MS },
    );
    return {
      sessionId: data.sessionId,
      reservations: (data.reservations ?? []).map((r) => mapReservation(r, numberById?.get(r.cartelaId))),
      failures: Array.isArray(data?.failures) ? data.failures : [],
    };
  },

  async reserveBulkBySession(
    sessionId: string,
    cartelaIds: string[],
    numberById?: ReadonlyMap<string, number>,
  ): Promise<BulkReservationResult> {
    const { data } = await apiClient.post<BulkReserveResponseDto>(
      `/games/sessions/${enc(sessionId)}/reserve-cartelas-bulk`,
      { cartelaIds },
      { timeoutMs: BULK_TIMEOUT_MS },
    );
    return {
      sessionId: data.sessionId || sessionId,
      reservations: (data.reservations ?? []).map((r) => mapReservation(r, numberById?.get(r.cartelaId))),
      failures: Array.isArray(data?.failures) ? data.failures : [],
    };
  },
};
