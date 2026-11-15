import { apiClient } from "@/lib/http/api-client";
import { CreateBingoClaimPayload, BingoClaimResponse } from "./claims.types";

export const claimsApi = {
  async claimBingo(payload: CreateBingoClaimPayload): Promise<BingoClaimResponse> {
    const { data } = await apiClient.post<BingoClaimResponse>(
      `/games/sessions/${payload.sessionId}/claim-bingo`,
      {
        gameCartelaId: payload.gameCartelaId,
        claimAttemptId: payload.claimAttemptId,
        clientTapAt: payload.clientTapAt || new Date().toISOString(),
        claimSource: payload.claimSource || "MANUAL",
      },
    );
    return data;
  },
};
