import { apiClient } from "@/lib/http/api-client";

export type LeaderboardPeriod = "TODAY" | "WEEK" | "ALL_TIME";

export interface ChampionEntry {
  rank: number;
  userId: string;
  playerName: string;
  avatarUrl?: string;
  totalWins: number;
  totalPrizeWon: number;
}

export interface HouseChampionsResponse {
  period: LeaderboardPeriod;
  items: ChampionEntry[];
  myRank?: {
    rank: number;
    totalWins: number;
    totalPrizeWon: number;
  } | null;
}

export const leaderboardApi = {
  async getChampions(period: LeaderboardPeriod = "TODAY"): Promise<HouseChampionsResponse> {
    const { data } = await apiClient.get<HouseChampionsResponse>(
      `/games/leaderboard/cartela-wins`,
      { params: { period } },
    );
    return data;
  },
};
