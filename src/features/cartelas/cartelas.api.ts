import { apiClient } from "@/lib/http/api-client";
import type { Cartela, RegisterCartelasResponse } from "./cartelas.types";

export type RegistrationPaymentSource =
  | "MONEY_WALLET"
  | "BONUS_CARTELA"
  | "BIG_GAME_TICKET";

export const cartelasApi = {
  async getMyCartelas(sessionId: string): Promise<Cartela[]> {
    const { data } = await apiClient.get<Cartela[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/my-cartelas`,
    );
    return Array.isArray(data) ? data : [];
  },

  async getAvailableCartelas(
    sessionId?: string,
  ): Promise<{ cartelas: Array<{ id: string; cartelaNumber: number; matrix?: number[][] }> }> {
    const { data } = await apiClient.get<{
      cartelas: Array<{ id: string; cartelaNumber: number; matrix?: number[][] }>;
    }>(`/cartelas`, {
      params: { sessionId },
    });
    return data || { cartelas: [] };
  },

  async registerCartela(
    sessionId: string,
    cartelaId: string,
    paymentSource: RegistrationPaymentSource = "MONEY_WALLET",
  ): Promise<RegisterCartelasResponse> {
    const idempotencyKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `reg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const { data } = await apiClient.post<RegisterCartelasResponse>(
      `/games/sessions/${encodeURIComponent(sessionId)}/register-cartela`,
      {
        cartelaId,
        paymentSource,
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
      },
    );
    return data;
  },

  async registerSlotCartelasBulk(
    slotId: string,
    cartelas: Array<{ cartelaId: string; cartelaNumber: number }>,
    paymentSource: RegistrationPaymentSource = "MONEY_WALLET",
  ): Promise<RegisterCartelasResponse> {
    const idempotencyKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `slotbulk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const { data } = await apiClient.post<RegisterCartelasResponse>(
      `/games/slots/${encodeURIComponent(slotId)}/register-cartelas-bulk`,
      {
        cartelas,
        paymentSource,
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
      },
    );
    return data;
  },
};
