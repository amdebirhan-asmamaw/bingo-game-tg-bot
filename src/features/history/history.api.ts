import { apiClient } from "@/lib/http/api-client";
import { toPaginated } from "@/lib/http/pagination";
import type { PaginatedResponse } from "@/types/pagination.types";

export interface HistoryCartelaBoard {
  id: string;
  cartelaId: string;
  cartelaNumber: number;
  isWinner: boolean;
  status: string;
  paymentSource?: string | null;
  blockReason?: string | null;
  blockCheckedAt?: string | null;
  activeNumberWhenBlocked?: number | null;
  b?: number[];
  i?: number[];
  n?: (number | null)[];
  g?: number[];
  o?: number[];
}

export interface HistoryChainRoundWinner {
  gameCartelaId?: string;
  cartelaNumber: number;
  phoneNumber?: string | null;
  amount?: string | number;
  isMine?: boolean;
}

export interface HistoryChainRoundResult {
  roundIndex: number;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  state?: string;
  prizeAmount?: number;
  paidAmount?: number;
  winners: HistoryChainRoundWinner[];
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
  winningBallNumber?: number | null;
  winningBallLetter?: string | null;
  myCartelas: HistoryCartelaBoard[];
  hasWinningCartela: boolean;
  roundResults?: HistoryChainRoundResult[];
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
  isMine: boolean;
  owner?: "ME" | "OTHER";
  phoneNumber?: string | null;
  amount: string;
  roundIndex?: number | null;
  winningBallCellIndex?: number | null;
  lastCalledNumber?: number | null;
  b?: number[];
  i?: number[];
  n?: (number | null)[];
  g?: number[];
  o?: number[];
  completedPatterns?: Array<{ name?: string; key?: string; cellIndexes?: number[]; cellIndices?: number[] }>;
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
  winningBallNumber?: number | null;
  winningBallLetter?: string | null;
  lastCalledNumber?: number | null;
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
    blockCheckedAt?: string | null;
    activeNumberWhenBlocked?: number | null;
    cartela?: {
      number?: number;
      b?: number[];
      i?: number[];
      n?: (number | null)[];
      g?: number[];
      o?: number[];
    };
  }>;
  roundResults?: Array<{
    roundIndex?: number;
    gameRuleKey?: string | null;
    gameRuleName?: string | null;
    gameRule?: { key?: string | null; name?: string | null } | null;
    state?: string;
    status?: string;
    prizeAmount?: string | number;
    paidAmount?: string | number;
    winners?: Array<{
      gameCartelaId?: string;
      cartelaNumber?: number;
      phoneNumber?: string | null;
      amount?: string | number;
      isMine?: boolean;
      owner?: string;
    }>;
  }>;
}

export function normalizeHistoryItem(raw: RawBackendHistoryItem): AttendedGameEntry {
  const myCartelas: HistoryCartelaBoard[] = (raw.myCartelas ?? []).map((c) => ({
    id: c.id,
    cartelaId: c.cartelaId,
    cartelaNumber: Number(c.cartelaNumber ?? c.cartela?.number ?? 0),
    isWinner: Boolean(c.isWinner || c.status === "WINNER"),
    status: c.status || "REGISTERED",
    paymentSource: c.paymentSource ?? null,
    blockReason: c.blockReason ?? null,
    blockCheckedAt: c.blockCheckedAt ?? null,
    activeNumberWhenBlocked:
      typeof c.activeNumberWhenBlocked === "number" ? c.activeNumberWhenBlocked : null,
    b: c.cartela?.b,
    i: c.cartela?.i,
    n: c.cartela?.n,
    g: c.cartela?.g,
    o: c.cartela?.o,
  }));

  const roundResults: HistoryChainRoundResult[] | undefined = Array.isArray(raw.roundResults)
    ? raw.roundResults.map((r, idx) => ({
        roundIndex: Number(r.roundIndex ?? idx + 1),
        gameRuleKey: r.gameRuleKey ?? r.gameRule?.key ?? null,
        gameRuleName: r.gameRuleName ?? r.gameRule?.name ?? null,
        state: r.state ?? r.status ?? "FINISHED",
        prizeAmount: r.prizeAmount != null ? Number(r.prizeAmount) : undefined,
        paidAmount: r.paidAmount != null ? Number(r.paidAmount) : undefined,
        winners: Array.isArray(r.winners)
          ? r.winners.map((w) => ({
              gameCartelaId: w.gameCartelaId,
              cartelaNumber: Number(w.cartelaNumber ?? 0),
              phoneNumber: w.phoneNumber ?? null,
              amount: w.amount,
              isMine: Boolean(w.isMine || w.owner === "ME"),
            }))
          : [],
      }))
    : undefined;

  return {
    id: raw.id || "",
    playCode: String(raw.playCode || raw.gameNumber || raw.id?.slice(-6) || "—"),
    slotName: raw.gameSlot?.name || "Friends Bingo",
    category: raw.gameSlot?.category,
    gameRuleKey: raw.gameRule?.key ?? raw.gameSlot?.gameRule?.key ?? null,
    gameRuleName: raw.gameRule?.name ?? raw.gameSlot?.gameRule?.name ?? null,
    entryFee: Number(raw.entryFee ?? 0),
    prizeAmount: Number(raw.prizeAmount ?? 0),
    status: raw.status || "FINISHED",
    finishedAt: raw.finishedAt || raw.createdAt || new Date().toISOString(),
    calledNumbersCount: Number(raw.calledNumbersCount ?? 0),
    winningBallNumber: raw.winningBallNumber ?? raw.lastCalledNumber ?? null,
    winningBallLetter: raw.winningBallLetter ?? null,
    myCartelas,
    hasWinningCartela: myCartelas.some((c) => c.isWinner),
    roundResults,
  };
}

function normalizeWinnerResultItem(raw: Record<string, unknown>, idx: number): SessionWinnerResultItem {
  const isMine = raw.isMine === true || raw.owner === "ME";
  const rawPatterns = Array.isArray(raw.completedPatterns)
    ? (raw.completedPatterns as Array<Record<string, unknown>>)
    : [];
  const completedPatterns = rawPatterns.map((p) => {
    const indexes = Array.isArray(p.cellIndexes)
      ? (p.cellIndexes as number[])
      : Array.isArray(p.cellIndices)
        ? (p.cellIndices as number[])
        : [];
    return {
      name: typeof p.name === "string" ? p.name : undefined,
      key: typeof p.key === "string" ? p.key : undefined,
      cellIndexes: indexes,
      cellIndices: indexes,
    };
  });

  const cartelaObj = (raw.cartela as Record<string, unknown> | undefined) ?? undefined;
  return {
    gameCartelaId: String(raw.gameCartelaId ?? raw.id ?? `winner-${idx}`),
    cartelaId: String(raw.cartelaId ?? ""),
    cartelaNumber: Number(raw.cartelaNumber ?? cartelaObj?.number ?? 0),
    isMine,
    owner: isMine ? "ME" : "OTHER",
    phoneNumber: typeof raw.phoneNumber === "string" ? raw.phoneNumber : null,
    amount: String(raw.amount ?? raw.prizeAmount ?? "0"),
    roundIndex: typeof raw.roundIndex === "number" ? raw.roundIndex : null,
    winningBallCellIndex:
      typeof raw.winningBallCellIndex === "number" ? raw.winningBallCellIndex : null,
    lastCalledNumber: typeof raw.lastCalledNumber === "number" ? raw.lastCalledNumber : null,
    b: (raw.b ?? cartelaObj?.b) as number[] | undefined,
    i: (raw.i ?? cartelaObj?.i) as number[] | undefined,
    n: (raw.n ?? cartelaObj?.n) as (number | null)[] | undefined,
    g: (raw.g ?? cartelaObj?.g) as number[] | undefined,
    o: (raw.o ?? cartelaObj?.o) as number[] | undefined,
    completedPatterns,
  };
}

export function normalizeSessionReplay(
  rawBalls: unknown,
  rawWinners: unknown,
): {
  calledNumbers: SessionCalledBall[];
  winnerResults: SessionWinnerResultItem[];
} {
  const ballsRecord = (rawBalls && typeof rawBalls === "object" ? rawBalls : {}) as Record<
    string,
    unknown
  >;
  const rawBallList = Array.isArray(rawBalls)
    ? rawBalls
    : Array.isArray(ballsRecord.calledNumbers)
      ? ballsRecord.calledNumbers
      : Array.isArray(ballsRecord.items)
        ? ballsRecord.items
        : [];

  const calledNumbers: SessionCalledBall[] = (rawBallList as Array<Record<string, unknown>>).map(
    (b, idx) => ({
      id: typeof b.id === "string" ? b.id : undefined,
      letter: String(b.letter ?? ""),
      number: Number(b.number ?? 0),
      callOrder: Number(b.callOrder ?? b.order ?? idx + 1),
      calledAt: typeof b.calledAt === "string" ? b.calledAt : typeof b.createdAt === "string" ? b.createdAt : undefined,
    }),
  );

  const winnersRecord = (rawWinners && typeof rawWinners === "object" ? rawWinners : {}) as Record<
    string,
    unknown
  >;
  const rawWinnerList = Array.isArray(rawWinners)
    ? rawWinners
    : Array.isArray(winnersRecord.winnerResults)
      ? winnersRecord.winnerResults
      : Array.isArray(winnersRecord.winners)
        ? winnersRecord.winners
        : [];

  const winnerResults = (rawWinnerList as Array<Record<string, unknown>>).map(
    normalizeWinnerResultItem,
  );

  return { calledNumbers, winnerResults };
}

export const historyApi = {
  async getMyHistory(page = 1, pageSize = 20): Promise<PaginatedResponse<AttendedGameEntry>> {
    const { data } = await apiClient.get<
      PaginatedResponse<RawBackendHistoryItem> | RawBackendHistoryItem[]
    >("/games/my-history", {
      params: { page, pageSize },
      headers: { "x-paginated": "true" },
    });

    const paginated = toPaginated(data, page, pageSize);
    return {
      ...paginated,
      items: paginated.items.map(normalizeHistoryItem),
    };
  },

  async getSessionReplay(sessionId: string): Promise<{
    calledNumbers: SessionCalledBall[];
    winnerResults: SessionWinnerResultItem[];
  }> {
    const [ballsRes, winnersRes] = await Promise.all([
      apiClient
        .get<unknown>(`/games/sessions/${encodeURIComponent(sessionId)}/called-numbers`)
        .catch(() => ({ data: [] })),
      apiClient
        .get<unknown>(`/games/sessions/${encodeURIComponent(sessionId)}/winner-results`)
        .catch(() => ({ data: [] })),
    ]);

    return normalizeSessionReplay(ballsRes.data, winnersRes.data);
  },
};
