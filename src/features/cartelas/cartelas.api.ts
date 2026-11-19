import { apiClient } from "@/lib/http/api-client";
import { Cartela, RegisterCartelasResponse } from "./cartelas.types";

export const cartelasApi = {
  async getMyCartelas(sessionId: string): Promise<Cartela[]> {
    const { data } = await apiClient.get<Cartela[]>(`/games/sessions/${sessionId}/my-cartelas`);
    return data;
  },

  async getAvailableCartelas(sessionId?: string): Promise<{ cartelas: Array<{ id: string; cartelaNumber: number }> }> {
    const { data } = await apiClient.get<{ cartelas: Array<{ id: string; cartelaNumber: number }> }>(`/cartelas`, {
      params: { sessionId },
    });
    return data;
  },

  async registerCartela(sessionId: string, cartelaId: string): Promise<RegisterCartelasResponse> {
    const idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `reg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const { data } = await apiClient.post<RegisterCartelasResponse>(
      `/games/sessions/${sessionId}/register-cartela`,
      {
        cartelaId,
        paymentSource: "MONEY_WALLET",
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
      },
    );
    return data;
  },

  async reserveCartelasBulk(
    sessionId: string,
    cartelaIds: string[],
  ): Promise<{ success: boolean; cartelas: Cartela[] }> {
    const idempotencyKey = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `bulk-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const { data } = await apiClient.post<{ success: boolean; cartelas: Cartela[] }>(
      `/games/sessions/${sessionId}/reserve-cartelas-bulk`,
      {
        cartelaIds,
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
