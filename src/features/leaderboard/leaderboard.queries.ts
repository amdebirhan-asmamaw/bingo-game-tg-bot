"use client";

import { useQuery } from "@tanstack/react-query";
import { leaderboardApi, type LeaderboardPeriod } from "./leaderboard.api";

export const leaderboardKeys = {
  all: ["leaderboard"] as const,
  champions: (period: LeaderboardPeriod) => [...leaderboardKeys.all, "champions", period] as const,
};

export function useChampionsQuery(period: LeaderboardPeriod) {
  return useQuery({
    queryKey: leaderboardKeys.champions(period),
    queryFn: () => leaderboardApi.getChampions(period),
    staleTime: 2 * 60_000,
  });
}
