import { apiClient } from "@/lib/http/api-client";

export type LeaderboardPeriod =
  | "today"
  | "week"
  | "last_week"
  | "last_30_days"
  | "all_time";

export const LEADERBOARD_PERIODS: readonly LeaderboardPeriod[] = [
  "today",
  "week",
  "last_week",
  "last_30_days",
  "all_time",
];

export interface ChampionEntry {
  rank: number;
  userId: string;
  displayName: string;
  cartelaWins: number;
  gamesWon: number;
}

export interface MyLeaderboardRank {
  rank: number;
  cartelaWins: number;
  gamesWon: number;
}

export interface HouseChampionsResponse {
  period: LeaderboardPeriod;
  labelStart?: string | null;
  labelEnd?: string | null;
  entries: ChampionEntry[];
  me: MyLeaderboardRank | null;
}

interface RawChampionEntry {
  rank?: number;
  userId?: string;
  displayName?: string | null;
  playerName?: string | null;
  fullName?: string | null;
  cartelaWins?: number;
  gamesWon?: number;
  totalWins?: number;
}

interface RawLeaderboardResponse {
  period?: string;
  labelStart?: string | null;
  labelEnd?: string | null;
  entries?: RawChampionEntry[];
  items?: RawChampionEntry[];
  me?: {
    rank?: number;
    cartelaWins?: number;
    gamesWon?: number;
    totalWins?: number;
  } | null;
  myRank?: {
    rank?: number;
    cartelaWins?: number;
    gamesWon?: number;
    totalWins?: number;
  } | null;
}

function normalizeEntry(raw: RawChampionEntry, index: number): ChampionEntry {
  const cartelaWins = Number(raw.cartelaWins ?? raw.totalWins ?? 0);
  const gamesWon = Number(raw.gamesWon ?? raw.totalWins ?? 0);
  return {
    rank: Number(raw.rank ?? index + 1),
    userId: String(raw.userId ?? `row-${index}`),
    displayName: String(raw.displayName || raw.playerName || raw.fullName || "Player"),
    cartelaWins: Number.isFinite(cartelaWins) ? cartelaWins : 0,
    gamesWon: Number.isFinite(gamesWon) ? gamesWon : 0,
  };
}

export function normalizeLeaderboardResponse(
  raw: RawLeaderboardResponse | null | undefined,
  fallbackPeriod: LeaderboardPeriod,
): HouseChampionsResponse {
  const rawEntries = Array.isArray(raw?.entries)
    ? raw.entries
    : Array.isArray(raw?.items)
      ? raw.items
      : [];
  const rawMe = raw?.me ?? raw?.myRank ?? null;
  const me: MyLeaderboardRank | null =
    rawMe && typeof rawMe.rank === "number"
      ? {
          rank: rawMe.rank,
          cartelaWins: Number(rawMe.cartelaWins ?? rawMe.totalWins ?? 0),
          gamesWon: Number(rawMe.gamesWon ?? rawMe.totalWins ?? 0),
        }
      : null;

  const periodRaw = String(raw?.period ?? fallbackPeriod).toLowerCase();
  const period = (LEADERBOARD_PERIODS as readonly string[]).includes(periodRaw)
    ? (periodRaw as LeaderboardPeriod)
    : fallbackPeriod;

  return {
    period,
    labelStart: raw?.labelStart ?? null,
    labelEnd: raw?.labelEnd ?? null,
    entries: rawEntries.map(normalizeEntry),
    me,
  };
}

export const leaderboardApi = {
  async getChampions(period: LeaderboardPeriod = "week"): Promise<HouseChampionsResponse> {
    const { data } = await apiClient.get<RawLeaderboardResponse>(
      `/games/leaderboard/cartela-wins`,
      { params: { period } },
    );
    return normalizeLeaderboardResponse(data, period);
  },
};
