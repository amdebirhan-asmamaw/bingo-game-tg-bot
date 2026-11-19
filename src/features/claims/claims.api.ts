import { apiClient } from "@/lib/http/api-client";
import type { BingoClaimResponse, CreateBingoClaimPayload } from "./claims.types";

export const claimsApi = {
  async claimBingo(payload: CreateBingoClaimPayload): Promise<BingoClaimResponse> {
    const body = {
      gameCartelaId: payload.gameCartelaId,
      claimAttemptId: payload.claimAttemptId,
      clientTapAt: payload.clientTapAt || new Date().toISOString(),
      claimSource: payload.claimSource || "MANUAL",
    };

    const { data } = await apiClient.post<BingoClaimResponse>(
      `/games/sessions/${encodeURIComponent(payload.sessionId)}/bingo`,
      body,
    );
    return data;
  },

  async getClaimStatus(
    sessionId: string,
    claimAttemptId: string,
  ): Promise<BingoClaimResponse> {
    const { data } = await apiClient.get<BingoClaimResponse>(
      `/games/sessions/${encodeURIComponent(sessionId)}/bingo-claims/${encodeURIComponent(claimAttemptId)}`,
    );
    return data;
  },
};
