import { apiClient } from "@/lib/http/api-client";
import { buildMatrixFromColumns } from "@/features/games/games.api";
import type {
  BulkRegisterFailure,
  Cartela,
  CartelaStatus,
  CatalogCartelaEntry,
  CatalogCartelasPage,
  RegisterCartelasResponse,
} from "./cartelas.types";

export type RegistrationPaymentSource =
  | "MONEY_WALLET"
  | "BONUS_CARTELA"
  | "BIG_GAME_TICKET";

const EMPTY_MATRIX: number[][] = [
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0],
];

const boardPreviewCache = new Map<string, number[][]>();

export function normalizeMyCartela(rawInput: unknown, fallbackSessionId = ""): Cartela {
  const raw = (rawInput ?? {}) as Record<string, unknown>;
  const nestedCartela =
    (raw.cartela as Record<string, unknown> | null | undefined) ?? undefined;

  const matrix =
    (nestedCartela ? buildMatrixFromColumns(nestedCartela) : undefined) ??
    buildMatrixFromColumns(raw) ??
    EMPTY_MATRIX;

  const cartelaId = String(raw.cartelaId ?? nestedCartela?.id ?? raw.id ?? "");
  const cartelaNumber = Number(
    raw.cartelaNumber ?? nestedCartela?.number ?? 0,
  );
  const status = (String(raw.status || "REGISTERED") as CartelaStatus);

  return {
    id: String(raw.id ?? cartelaId),
    cartelaId,
    cartelaNumber,
    sessionId: String(raw.gameSessionId ?? raw.sessionId ?? fallbackSessionId),
    userId: raw.userId ? String(raw.userId) : undefined,
    status,
    isWinner: Boolean(raw.isWinner ?? status === "WINNER"),
    paymentSource: typeof raw.paymentSource === "string" ? raw.paymentSource : null,
    blockReason: typeof raw.blockReason === "string" ? raw.blockReason : null,
    blockCheckedAt: typeof raw.blockCheckedAt === "string" ? raw.blockCheckedAt : null,
    activeNumberWhenBlocked:
      raw.activeNumberWhenBlocked != null ? Number(raw.activeNumberWhenBlocked) : null,
    matrix,
  };
}

export function normalizeCatalogResponse(rawInput: unknown): CatalogCartelasPage {
  const toEntry = (item: Record<string, unknown>): CatalogCartelaEntry => ({
    id: String(item.id ?? ""),
    cartelaNumber: Number(item.number ?? item.cartelaNumber ?? 0),
  });

  if (Array.isArray(rawInput)) {
    const items = rawInput.map((row) => toEntry((row ?? {}) as Record<string, unknown>));
    return { items, nextCursor: null, total: items.length };
  }

  const record = (rawInput ?? {}) as Record<string, unknown>;
  const rawList = Array.isArray(record.items)
    ? record.items
    : Array.isArray(record.cartelas)
      ? record.cartelas
      : [];
  const items = rawList.map((row) => toEntry((row ?? {}) as Record<string, unknown>));
  return {
    items,
    nextCursor: typeof record.nextCursor === "string" ? record.nextCursor : null,
    total: typeof record.total === "number" ? record.total : items.length,
  };
}

export interface CatalogQueryParams {
  limit?: number;
  cursor?: string | null;
  search?: string;
  shuffle?: boolean;
}

export const cartelasApi = {
  async getMyCartelas(sessionId: string): Promise<Cartela[]> {
    const { data } = await apiClient.get<unknown[]>(
      `/games/sessions/${encodeURIComponent(sessionId)}/my-cartelas`,
    );
    return Array.isArray(data)
      ? data.map((row) => normalizeMyCartela(row, sessionId))
      : [];
  },

  /**
   * Fetches the cartela number catalog (`GET /cartelas`).
   * IMPORTANT: Backend `GetCartelaCatalogQueryDto` has `forbidNonWhitelisted: true`
   * and ONLY accepts `limit`, `cursor`, `search`, and `shuffle` (never `sessionId`).
   */
  async getCatalogCartelas(params: CatalogQueryParams = {}): Promise<CatalogCartelasPage> {
    const query: Record<string, string | number | boolean> = {};
    if (params.limit && params.limit > 0) query.limit = params.limit;
    if (params.cursor) query.cursor = params.cursor;
    if (params.search && params.search.trim()) query.search = params.search.trim();
    if (params.shuffle) query.shuffle = true;

    const { data } = await apiClient.get<unknown>("/cartelas", {
      params: query,
    });
    return normalizeCatalogResponse(data);
  },

  /**
   * Fetches a cartela's 5×5 board numbers (`GET /cartelas/:cartelaId/board`).
   * Backend requires the caller to hold a reservation or own the cartela in `sessionId`.
   */
  async getCartelaBoard(cartelaId: string, sessionId?: string): Promise<number[][]> {
    const cached = boardPreviewCache.get(cartelaId);
    if (cached) return cached;

    const { data } = await apiClient.get<Record<string, unknown>>(
      `/cartelas/${encodeURIComponent(cartelaId)}/board`,
      { params: sessionId ? { sessionId } : undefined },
    );
    const matrix = buildMatrixFromColumns(data || {});
    if (!matrix) {
      throw new Error("Board numbers unavailable for this cartela");
    }
    boardPreviewCache.set(cartelaId, matrix);
    return matrix;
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

    const { data } = await apiClient.post<Record<string, unknown>>(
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
    const cartela = normalizeMyCartela(data, sessionId);
    return {
      success: true,
      registeredCount: 1,
      cartelas: [cartela],
      failures: [],
    };
  },

  async registerSlotCartela(
    slotId: string,
    cartelaId: string,
    paymentSource: RegistrationPaymentSource = "MONEY_WALLET",
  ): Promise<RegisterCartelasResponse> {
    const idempotencyKey =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `slotreg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

    const { data } = await apiClient.post<Record<string, unknown>>(
      `/games/slots/${encodeURIComponent(slotId)}/register-cartela`,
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
    const cartela = normalizeMyCartela(data);
    return {
      success: true,
      registeredCount: 1,
      cartelas: [cartela],
      failures: [],
    };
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

    const { data } = await apiClient.post<Record<string, unknown>>(
      `/games/slots/${encodeURIComponent(slotId)}/register-cartelas-bulk`,
      {
        cartelas,
        paymentSource,
      },
      {
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        timeoutMs: 30_000,
      },
    );

    const rawSuccesses = Array.isArray(data?.successes)
      ? data.successes
      : Array.isArray(data?.cartelas)
        ? data.cartelas
        : [];
    const rawFailures = Array.isArray(data?.failures) ? data.failures : [];

    const normalizedCartelas = rawSuccesses.map((row) => normalizeMyCartela(row));
    const failures: BulkRegisterFailure[] = rawFailures.map((fRaw) => {
      const f = (fRaw ?? {}) as Record<string, unknown>;
      return {
        cartelaId: f.cartelaId ? String(f.cartelaId) : undefined,
        cartelaNumber: f.cartelaNumber != null ? Number(f.cartelaNumber) : undefined,
        reason: typeof f.reason === "string" ? f.reason : typeof f.message === "string" ? f.message : undefined,
        code: typeof f.code === "string" ? f.code : undefined,
      };
    });

    return {
      success: normalizedCartelas.length > 0 && failures.length === 0,
      registeredCount: normalizedCartelas.length,
      cartelas: normalizedCartelas,
      failures,
    };
  },
};
