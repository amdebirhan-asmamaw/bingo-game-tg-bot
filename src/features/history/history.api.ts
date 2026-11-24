import { apiClient } from "@/lib/http/api-client";
import type { PaginatedResponse } from "@/types/pagination.types";

export interface HistoryCartelaBoard {
  id: string;
  cartelaId: string;
  cartelaNumber: number;
  isWinner: boolean;
  status: string;
  paymentSource?: string | null;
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
  callOrder: number;
  calledAt?: string;
}

export interface SessionWinnerResultItem {
  gameCartelaId: string;
  cartelaId: string;
  cartelaNumber: number;
  owner?: "ME" | "OTHER";
  phoneNumber?: string | null;
  amount: string;
  b?: number[];
  i?: number[];
  n?: (number | null)[];
  g?: number[];
  o?: number[];
  completedPatterns?: Array<{ name?: string; key?: string; cellIndices?: number[] }>;
}

interface RawBackendHistoryItem {
  id?: string;
  playCode?: string | null;
  gameNumber?: number | string;
  entryFee?: string | number;
  prizeAmount?: string | number;
  status?: string;
  finishedAt?: string | null;
  createdAt?: string;
  calledNumbersCount?: number;
  gameSlot?: {
    name?: string;
    category?: string;
    gameRule?: { name?: string | null } | null;
  } | null;
  myCartelas?: Array<{
    id: string;
    cartelaId: string;
    cartelaNumber?: number;
    isWinner?: boolean;
    status?: string;
    paymentSource?: string | null;
    cartela?: {
      number?: number;
      b?: number[];
      i?: number[];
      n?: (number | null)[];
      g?: number[];
      o?: number[];
    };
  }>;
}

function normalizeHistoryItem(raw: RawBackendHistoryItem): AttendedGameEntry {
  const myCartelas: HistoryCartelaBoard[] = (raw.myCartelas ?? []).map((c) => ({
    id: c.id,
    cartelaId: c.cartelaId,
    cartelaNumber: Number(c.cartelaNumber ?? c.cartela?.number ?? 0),
    isWinner: Boolean(c.isWinner),
    status: c.status || "ACTIVE",
    paymentSource: c.paymentSource ?? null,
    b: c.cartela?.b,
    i: c.cartela?.i,
    n: c.cartela?.n,
    g: c.cartela?.g,
    o: c.cartela?.o,
  }));

  return {
    id: raw.id || "",
    playCode: String(raw.playCode || raw.gameNumber || raw.id?.slice(-6) || "—"),
    slotName: raw.gameSlot?.name || "Friends Bingo",
    category: raw.gameSlot?.category,
    gameRuleName: raw.gameSlot?.gameRule?.name ?? null,
    entryFee: Number(raw.entryFee ?? 0),
    prizeAmount: Number(raw.prizeAmount ?? 0),
    status: raw.status || "FINISHED",
    finishedAt: raw.finishedAt || raw.createdAt || new Date().toISOString(),
    calledNumbersCount: Number(raw.calledNumbersCount ?? 0),
    myCartelas,
    hasWinningCartela: myCartelas.some((c) => c.isWinner),
  };
}

interface RawWinnerResultItem {
  gameCartelaId: string;
  cartelaId: string;
  cartelaNumber: number;
  owner?: "ME" | "OTHER";
  phoneNumber?: string | null;
  amount: string;
  b?: number[];
  i?: (number | string)[];
  n?: (number | string | null)[];
  g?: number[];
  o?: number[];
  completedPatterns?: Array<{
    name?: string;
    key?: string;
    cellIndices?: number[];
    cells?: Array<[number, number]>;
  }>;
}

function toNumericColumn(col: Array<number | string | null> | undefined): (number | null)[] | undefined {
  if (!Array.isArray(col)) return undefined;
  return col.map((cell) => {
    if (cell == null || cell === "FREE") return null;
    const n = Number(cell);
    return Number.isFinite(n) ? n : null;
  });
}

function normalizeWinnerResult(item: RawWinnerResultItem): SessionWinnerResultItem {
  return {
    gameCartelaId: item.gameCartelaId,
    cartelaId: item.cartelaId,
    cartelaNumber: Number(item.cartelaNumber),
    owner: item.owner,
    phoneNumber: item.phoneNumber ?? null,
    amount: String(item.amount ?? "0"),
    b: item.b?.map(Number),
    i: item.i?.map(Number),
    n: toNumericColumn(item.n),
    g: item.g?.map(Number),
    o: item.o?.map(Number),
    completedPatterns: (item.completedPatterns ?? []).map((p) => {
      const cellIndices =
        Array.isArray(p.cellIndices) && p.cellIndices.length > 0
          ? p.cellIndices
          : (p.cells ?? [])
              .filter((c): c is [number, number] => Array.isArray(c) && c.length === 2)
              .map(([row, col]) => row * 5 + col);
      return { name: p.name ?? p.key, key: p.key, cellIndices };
    }),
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
    winnerResults: SessionWinnerResultItem[];
  }> {
    const [ballsRes, winnersRes] = await Promise.all([
      apiClient
        .get<SessionCalledBall[] | { items?: SessionCalledBall[]; calledNumbers?: SessionCalledBall[] }>(
          `/games/sessions/${encodeURIComponent(sessionId)}/called-numbers`,
        )
        .catch(() => ({ data: [] as SessionCalledBall[] })),
      apiClient
        .get<
          | RawWinnerResultItem[]
          | { winnerResults?: RawWinnerResultItem[]; winners?: RawWinnerResultItem[] }
        >(`/games/sessions/${encodeURIComponent(sessionId)}/winner-results`)
        .catch(() => ({ data: [] as RawWinnerResultItem[] })),
    ]);

    const rawBalls = ballsRes.data;
    const calledNumbers = Array.isArray(rawBalls)
      ? rawBalls
      : Array.isArray(rawBalls?.calledNumbers)
        ? rawBalls.calledNumbers
        : Array.isArray(rawBalls?.items)
          ? rawBalls.items
          : [];

    const rawWinners = winnersRes.data;
    const rawWinnerList = Array.isArray(rawWinners)
      ? rawWinners
      : Array.isArray(rawWinners?.winnerResults)
        ? rawWinners.winnerResults
        : Array.isArray(rawWinners?.winners)
          ? rawWinners.winners
          : [];

    return {
      calledNumbers,
      winnerResults: rawWinnerList.map(normalizeWinnerResult),
    };
  },
};
