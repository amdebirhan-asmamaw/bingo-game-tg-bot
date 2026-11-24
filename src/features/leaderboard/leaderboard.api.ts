import { apiClient } from "@/lib/http/api-client";

export type LeaderboardPeriod = "TODAY" | "WEEK" | "LAST_WEEK" | "LAST_30_DAYS" | "ALL_TIME";

export interface ChampionEntry {
  rank: number;
  userId: string;
  displayName: string;
  cartelaWins: number;
  gamesWon: number;
}

export interface HouseChampionsResponse {
  period: LeaderboardPeriod;
  labelStart?: string | null;
  labelEnd?: string | null;
  entries: ChampionEntry[];
  me: {
    rank: number;
    cartelaWins: number;
    gamesWon: number;
  } | null;
}

interface RawChampionEntry {
  rank?: number;
  userId?: string;
  displayName?: string;
  playerName?: string;
  cartelaWins?: number;
  totalWins?: number;
  gamesWon?: number;
}

interface RawLeaderboardResponse {
  period?: LeaderboardPeriod;
  labelStart?: string | null;
  labelEnd?: string | null;
  entries?: RawChampionEntry[];
  items?: RawChampionEntry[];
  me?: {
    rank?: number;
    cartelaWins?: number;
    totalWins?: number;
    gamesWon?: number;
  } | null;
  myRank?: {
    rank?: number;
    cartelaWins?: number;
    totalWins?: number;
    gamesWon?: number;
  } | null;
}

export function normalizeLeaderboard(
  raw: unknown,
  fallbackPeriod: LeaderboardPeriod = "TODAY",
): HouseChampionsResponse {
  const data = (raw && typeof raw === "object" ? raw : {}) as RawLeaderboardResponse;
  const rawList = Array.isArray(data.entries)
    ? data.entries
    : Array.isArray(data.items)
      ? data.items
      : [];

  const entries: ChampionEntry[] = rawList.map((entry, idx) => ({
    rank: Number(entry.rank ?? idx + 1),
    userId: String(entry.userId ?? `rank-${idx + 1}`),
    displayName: String(entry.displayName || entry.playerName || "Player"),
    cartelaWins: Number(entry.cartelaWins ?? entry.totalWins ?? 0),
    gamesWon: Number(entry.gamesWon ?? entry.totalWins ?? 0),
  }));

  const rawMe = data.me ?? data.myRank ?? null;
  const me =
    rawMe && typeof rawMe === "object" && rawMe.rank != null
      ? {
          rank: Number(rawMe.rank),
          cartelaWins: Number(rawMe.cartelaWins ?? rawMe.totalWins ?? 0),
          gamesWon: Number(rawMe.gamesWon ?? rawMe.totalWins ?? 0),
        }
      : null;

  return {
    period: data.period ?? fallbackPeriod,
    labelStart: data.labelStart ?? null,
    labelEnd: data.labelEnd ?? null,
    entries,
    me,
  };
}

export const leaderboardApi = {
  async getChampions(period: LeaderboardPeriod = "TODAY"): Promise<HouseChampionsResponse> {
    const { data } = await apiClient.get<unknown>("/games/leaderboard/cartela-wins", {
      params: { period },
    });
    return normalizeLeaderboard(data, period);
  },
};
