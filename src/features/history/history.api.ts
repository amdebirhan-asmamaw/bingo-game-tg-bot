import { apiClient } from "@/lib/http/api-client";
import { columnsToMatrix } from "@/features/cartelas/cartelas.mappers";
import type { CartelaColumnDto } from "@/features/games/contracts/backend.dto";
import { mapWinnerResults } from "@/features/games/games.mappers";
import type { SessionWinnerResult } from "@/features/games/games.types";
import type { PaginatedResponse } from "@/types/pagination.types";

export interface HistoryCartelaBoard {
  id: string;
  cartelaId: string;
  cartelaNumber: number;
  isWinner: boolean;
  status: string;
  paymentSource?: string | null;
  blockReason?: string | null;
  activeNumberWhenBlocked?: { letter: string; number: number } | null;
  matrix?: number[][];
  b?: number[];
  i?: number[];
  n?: (number | null)[];
  g?: number[];
  o?: number[];
}

export interface AttendedGameEntry {
  id: string;
  playCode: string;
  slotName: string;
  category?: string;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  entryFee: number;
  prizeAmount: number;
  status: string;
  finishedAt: string;
  calledNumbersCount: number;
  myCartelas: HistoryCartelaBoard[];
  hasWinningCartela: boolean;
}

export interface SessionCalledBall {
  id?: string;
  letter: string;
  number: number;
  order?: number;
  callOrder: number;
  calledAt?: string;
}

export function normalizeReplayCalledBalls(rawBalls: unknown): SessionCalledBall[] {
  const list = Array.isArray(rawBalls)
    ? rawBalls
    : rawBalls && typeof rawBalls === "object"
      ? Array.isArray((rawBalls as { calledNumbers?: unknown[] }).calledNumbers)
        ? (rawBalls as { calledNumbers: unknown[] }).calledNumbers
        : Array.isArray((rawBalls as { items?: unknown[] }).items)
          ? (rawBalls as { items: unknown[] }).items
          : []
      : [];

  return list
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item, idx) => {
      const orderNum = Number(item.order ?? item.callOrder ?? idx + 1);
      const safeOrder = Number.isFinite(orderNum) && orderNum > 0 ? orderNum : idx + 1;
      const num = Number(item.number ?? 0);
      return {
        id: typeof item.id === "string" ? item.id : undefined,
        letter: typeof item.letter === "string" ? item.letter : "",
        number: Number.isFinite(num) ? num : 0,
        order: safeOrder,
        callOrder: safeOrder,
        calledAt:
          typeof item.calledAt === "string"
            ? item.calledAt
            : typeof item.createdAt === "string"
              ? item.createdAt
              : undefined,
      };
    })
    .filter((ball) => ball.number > 0)
    .sort((a, b) => a.callOrder - b.callOrder);
}

export interface RawBackendHistoryItem {
  id?: string;
  playCode?: string | null;
  gameNumber?: number | string;
  entryFee?: string | number;
  prizeAmount?: string | number;
  status?: string;
  finishedAt?: string | null;
  createdAt?: string;
  calledNumbersCount?: number;
  gameRule?: { key?: string | null; name?: string | null } | null;
  gameSlot?: {
    name?: string;
    category?: string;
    gameRule?: { key?: string | null; name?: string | null } | null;
  } | null;
  myCartelas?: Array<{
    id: string;
    cartelaId: string;
    cartelaNumber?: number;
    isWinner?: boolean;
    status?: string;
    paymentSource?: string | null;
    blockReason?: string | null;
    activeNumberWhenBlocked?: { letter: string; number: number } | null;
    cartela?: {
      number?: number;
      b?: CartelaColumnDto;
      i?: CartelaColumnDto;
      n?: CartelaColumnDto;
      g?: CartelaColumnDto;
      o?: CartelaColumnDto;
    };
  }>;
}

function hasBoardColumns(
  cartela: NonNullable<RawBackendHistoryItem["myCartelas"]>[number]["cartela"],
): boolean {
  if (!cartela) return false;
  return [cartela.b, cartela.i, cartela.n, cartela.g, cartela.o].every(
    (col) => Array.isArray(col) && col.length === 5,
  );
}

export function normalizeHistoryItem(raw: RawBackendHistoryItem): AttendedGameEntry {
  const myCartelas: HistoryCartelaBoard[] = (raw.myCartelas ?? []).map((c) => {
    const matrix = hasBoardColumns(c.cartela) ? columnsToMatrix(c.cartela!) : undefined;
    return {
      id: c.id,
      cartelaId: c.cartelaId,
      cartelaNumber: Number(c.cartelaNumber ?? c.cartela?.number ?? 0),
      isWinner: Boolean(c.isWinner),
      status: c.status || "ACTIVE",
      paymentSource: c.paymentSource ?? null,
      blockReason: c.blockReason ?? null,
      activeNumberWhenBlocked: c.activeNumberWhenBlocked ?? null,
      matrix,
      b: matrix?.[0],
      i: matrix?.[1],
      n: matrix?.[2]?.map((v) => (v > 0 ? v : null)),
      g: matrix?.[3],
      o: matrix?.[4],
    };
  });

  const rule = raw.gameRule ?? raw.gameSlot?.gameRule ?? null;

  return {
    id: raw.id || "",
    playCode: String(raw.playCode || raw.gameNumber || raw.id?.slice(-6) || "—"),
    slotName: raw.gameSlot?.name || "Friends Bingo",
    category: raw.gameSlot?.category,
    gameRuleKey: rule?.key ?? null,
    gameRuleName: rule?.name ?? null,
    entryFee: Number(raw.entryFee ?? 0),
    prizeAmount: Number(raw.prizeAmount ?? 0),
    status: raw.status || "FINISHED",
    finishedAt: raw.finishedAt || raw.createdAt || new Date().toISOString(),
    calledNumbersCount: Number(raw.calledNumbersCount ?? 0),
    myCartelas,
    hasWinningCartela: myCartelas.some((c) => c.isWinner),
  };
}

export const historyApi = {
  async getMyHistory(page = 1, pageSize = 20): Promise<PaginatedResponse<AttendedGameEntry>> {
    const { data } = await apiClient.get<
      PaginatedResponse<RawBackendHistoryItem> | RawBackendHistoryItem[]
    >("/games/my-history", {
      params: { page, pageSize },
      headers: { "x-paginated": "true" },
    });

    if (Array.isArray(data)) {
      return {
        items: data.map(normalizeHistoryItem),
        pagination: { page, pageSize, total: data.length, totalPages: 1 },
      };
    }

    const items = (data?.items ?? []).map(normalizeHistoryItem);
    return {
      items,
      pagination: data?.pagination ?? {
        page,
        pageSize,
        total: items.length,
        totalPages: 1,
      },
    };
  },

  async getSessionReplay(sessionId: string): Promise<{
    calledNumbers: SessionCalledBall[];
    winnerResults: SessionWinnerResult[];
  }> {
    const [ballsRes, winnersRes] = await Promise.all([
      apiClient
        .get<SessionCalledBall[] | { items?: SessionCalledBall[]; calledNumbers?: SessionCalledBall[] }>(
          `/games/sessions/${encodeURIComponent(sessionId)}/called-numbers`,
        )
        .catch(() => ({ data: [] as SessionCalledBall[] })),
      apiClient
        .get<unknown>(`/games/sessions/${encodeURIComponent(sessionId)}/winner-results`)
        .catch(() => ({ data: [] as unknown[] })),
    ]);

    return {
      calledNumbers: normalizeReplayCalledBalls(ballsRes.data),
      winnerResults: mapWinnerResults(winnersRes.data),
    };
  },
};
