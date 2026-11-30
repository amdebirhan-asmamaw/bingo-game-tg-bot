"use client";

import { useQuery } from "@tanstack/react-query";
import { historyApi } from "./history.api";

export const historyKeys = {
  all: ["history"] as const,
  myHistory: (page: number) => [...historyKeys.all, "my-history", page] as const,
  replay: (sessionId: string) => [...historyKeys.all, "replay", sessionId] as const,
};

/** The player's attended games, one page at a time. */
export function useMyHistoryQuery(page: number, enabled = true) {
  return useQuery({
    queryKey: historyKeys.myHistory(page),
    queryFn: () => historyApi.getMyHistory(page, 20),
    enabled,
    staleTime: 60_000,
  });
}

/** Called numbers + winners of a finished session (immutable once finished). */
export function useSessionReplayQuery(sessionId: string | null | undefined) {
  return useQuery({
    queryKey: historyKeys.replay(sessionId ?? ""),
    queryFn: () => historyApi.getSessionReplay(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 5 * 60_000,
  });
}
