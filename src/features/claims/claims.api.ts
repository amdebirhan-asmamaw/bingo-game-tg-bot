import { apiClient } from "@/lib/http/api-client";
import { mapClaimResponse, type ClaimOutcome } from "@/features/games/games.mappers";
import type { CreateBingoClaimPayload } from "./claims.types";

const enc = encodeURIComponent;

/** Mobile parity: a claim that takes longer than this is re-checked by attempt id, never assumed lost. */
export const CLAIM_SUBMIT_TIMEOUT_MS = 6_000;

export const claimsApi = {
  async claimBingo(payload: CreateBingoClaimPayload): Promise<ClaimOutcome> {
    const { data } = await apiClient.post<unknown>(
      `/games/sessions/${enc(payload.sessionId)}/bingo`,
      {
        gameCartelaId: payload.gameCartelaId,
        claimAttemptId: payload.claimAttemptId,
        clientTapAt: payload.clientTapAt ?? new Date().toISOString(),
        claimSource: payload.claimSource ?? "MANUAL",
      },
      { timeoutMs: CLAIM_SUBMIT_TIMEOUT_MS },
    );
    return { ...mapClaimResponse(data), claimAttemptId: payload.claimAttemptId };
  },

  async getClaimStatus(sessionId: string, claimAttemptId: string): Promise<ClaimOutcome> {
    const { data } = await apiClient.get<unknown>(
      `/games/sessions/${enc(sessionId)}/bingo-claims/${enc(claimAttemptId)}`,
    );
    return { ...mapClaimResponse(data), claimAttemptId };
  },
};
