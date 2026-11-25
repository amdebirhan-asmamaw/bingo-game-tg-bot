import { apiClient, ApiError } from "@/lib/http/api-client";
import type { CompletedPatternProof } from "@/features/games/games.types";
import type {
  BingoClaimResponse,
  BingoClaimStatus,
  CreateBingoClaimPayload,
  PersistedClaimAttempt,
} from "./claims.types";

const CLAIM_ATTEMPT_STORAGE_KEY = "fb_pending_bingo_claims_v1";
const CLAIM_POST_TIMEOUT_MS = 6_000;
const CLAIM_TTL_MS = 5 * 60_000;

function readPersistedMap(): Record<string, PersistedClaimAttempt> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CLAIM_ATTEMPT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PersistedClaimAttempt>;
    const now = Date.now();
    const fresh: Record<string, PersistedClaimAttempt> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.createdAt === "number" && now - v.createdAt < CLAIM_TTL_MS) {
        fresh[k] = v;
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

function writePersistedMap(map: Record<string, PersistedClaimAttempt>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CLAIM_ATTEMPT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export const claimAttemptStorage = {
  key(sessionId: string, gameCartelaId: string): string {
    return `${sessionId}:${gameCartelaId}`;
  },
  save(attempt: PersistedClaimAttempt): void {
    const map = readPersistedMap();
    map[this.key(attempt.sessionId, attempt.gameCartelaId)] = attempt;
    writePersistedMap(map);
  },
  get(sessionId: string, gameCartelaId: string): PersistedClaimAttempt | null {
    const map = readPersistedMap();
    return map[this.key(sessionId, gameCartelaId)] ?? null;
  },
  clear(sessionId: string, gameCartelaId: string): void {
    const map = readPersistedMap();
    delete map[this.key(sessionId, gameCartelaId)];
    writePersistedMap(map);
  },
};

function normalizeClaimStatus(value: unknown): BingoClaimStatus {
  const str = String(value || "").toUpperCase();
  switch (str) {
    case "PENDING":
    case "CHECKING":
    case "VALID":
    case "INVALID":
    case "FAILED":
    case "ALREADY_RESOLVED":
      return str;
    default:
      return "UNKNOWN";
  }
}

/**
 * Normalizes backend `POST /games/sessions/:id/bingo` &
 * `GET /games/sessions/:id/bingo-claims/:claimAttemptId` payloads:
 * Backend returns `{ claim: { id, claimAttemptId, status, reason, reasonCode, failureCode },
 *   isWinner, gameStatus, gameCartelaStatus, reasonCode, failureCode, retryAllowed,
 *   winnerWindowEndsAt, nextAutoCallAt, completedPatterns, lastCalledNumber }`.
 */
export function normalizeBingoClaimResponse(
  rawInput: unknown,
  fallbackAttemptId = "",
): BingoClaimResponse {
  const raw = (rawInput ?? {}) as Record<string, unknown>;
  const claim =
    raw.claim && typeof raw.claim === "object"
      ? (raw.claim as Record<string, unknown>)
      : raw;

  const status = normalizeClaimStatus(claim.status ?? raw.status);
  const reason =
    (typeof claim.reason === "string" && claim.reason) ||
    (typeof raw.reason === "string" && raw.reason) ||
    null;
  const message =
    (typeof raw.message === "string" && raw.message) ||
    reason ||
    undefined;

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

  return {
    claimId: claim.id ? String(claim.id) : undefined,
    claimAttemptId: String(claim.claimAttemptId ?? raw.claimAttemptId ?? fallbackAttemptId),
    status,
    isWinner: Boolean(raw.isWinner ?? status === "VALID"),
    message,
    reason,
    reasonCode: (claim.reasonCode ?? raw.reasonCode ?? null) as string | null,
    failureCode: (claim.failureCode ?? raw.failureCode ?? null) as string | null,
    retryAllowed: typeof raw.retryAllowed === "boolean" ? raw.retryAllowed : undefined,
    gameStatus: typeof raw.gameStatus === "string" ? raw.gameStatus : null,
    gameCartelaStatus:
      typeof raw.gameCartelaStatus === "string" ? raw.gameCartelaStatus : null,
    winnerWindowEndsAt:
      typeof raw.winnerWindowEndsAt === "string" ? raw.winnerWindowEndsAt : null,
    nextAutoCallAt: typeof raw.nextAutoCallAt === "string" ? raw.nextAutoCallAt : null,
    completedPatterns,
    lastCalledNumber:
      raw.lastCalledNumber != null ? Number(raw.lastCalledNumber) : null,
    winnerCartelaId: raw.winnerCartelaId ? String(raw.winnerCartelaId) : undefined,
    prizeAmount: raw.prizeAmount != null ? Number(raw.prizeAmount) : undefined,
  };
}

export const claimsApi = {
  async claimBingo(payload: CreateBingoClaimPayload): Promise<BingoClaimResponse> {
    const body = {
      gameCartelaId: payload.gameCartelaId,
      claimAttemptId: payload.claimAttemptId,
      clientTapAt: payload.clientTapAt || new Date().toISOString(),
      claimSource: payload.claimSource || "MANUAL",
    };

    const { data } = await apiClient.post<unknown>(
      `/games/sessions/${encodeURIComponent(payload.sessionId)}/bingo`,
      body,
      { timeoutMs: CLAIM_POST_TIMEOUT_MS },
    );
    return normalizeBingoClaimResponse(data, payload.claimAttemptId);
  },

  async getClaimStatus(
    sessionId: string,
    claimAttemptId: string,
  ): Promise<BingoClaimResponse> {
    const { data } = await apiClient.get<unknown>(
      `/games/sessions/${encodeURIComponent(sessionId)}/bingo-claims/${encodeURIComponent(claimAttemptId)}`,
      { timeoutMs: 6_000 },
    );
    return normalizeBingoClaimResponse(data, claimAttemptId);
  },

  /**
   * Durable claim recovery loop: persists attemptId before POST, falls back to
   * polling `GET .../bingo-claims/:claimAttemptId` on timeout or PENDING/CHECKING,
   * and performs one bounded same-UUID POST retry if status returns 404 (dropped POST).
   */
  async submitAndResolveClaim(
    payload: CreateBingoClaimPayload,
    maxPollAttempts = 4,
  ): Promise<BingoClaimResponse> {
    claimAttemptStorage.save({
      sessionId: payload.sessionId,
      gameCartelaId: payload.gameCartelaId,
      claimAttemptId: payload.claimAttemptId,
      claimSource: payload.claimSource || "MANUAL",
      createdAt: Date.now(),
    });

    let result: BingoClaimResponse | null = null;
    try {
      result = await this.claimBingo(payload);
    } catch (err) {
      // On timeout / network error, recover by polling claimAttemptId
      const isTimeoutOrNetwork =
        (err instanceof ApiError && (err.status === 408 || err.status >= 502)) ||
        !(err instanceof ApiError);
      if (!isTimeoutOrNetwork) {
        claimAttemptStorage.clear(payload.sessionId, payload.gameCartelaId);
        throw err;
      }
    }

    let retriedPostOn404 = false;
    for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
      if (
        result &&
        result.status !== "PENDING" &&
        result.status !== "CHECKING" &&
        result.status !== "UNKNOWN"
      ) {
        claimAttemptStorage.clear(payload.sessionId, payload.gameCartelaId);
        return result;
      }

      await new Promise((resolve) => setTimeout(resolve, 900 + attempt * 350));

      try {
        result = await this.getClaimStatus(payload.sessionId, payload.claimAttemptId);
      } catch (pollErr) {
        if (pollErr instanceof ApiError && pollErr.status === 404 && !retriedPostOn404) {
          retriedPostOn404 = true;
          try {
            result = await this.claimBingo(payload);
          } catch {
            // Continue polling
          }
        }
      }
    }

    if (result) {
      if (
        result.status === "VALID" ||
        result.status === "INVALID" ||
        result.status === "FAILED" ||
        result.status === "ALREADY_RESOLVED"
      ) {
        claimAttemptStorage.clear(payload.sessionId, payload.gameCartelaId);
      }
      return result;
    }

    return {
      claimAttemptId: payload.claimAttemptId,
      status: "PENDING",
      isWinner: false,
      message: "Still checking your Bingo claim. Tap Recheck if it does not resolve.",
    };
  },
};
