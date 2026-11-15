import { useQuery } from "@tanstack/react-query";
import { gamesApi } from "./games.api";

export const gameKeys = {
  all: ["games"] as const,
  operations: () => [...gameKeys.all, "operations", "current"] as const,
  session: (id: string) => [...gameKeys.all, "session", id] as const,
  calledNumbers: (id: string) => [...gameKeys.all, "called-numbers", id] as const,
};

export function useCurrentOperations() {
  return useQuery({
    queryKey: gameKeys.operations(),
    queryFn: () => gamesApi.getCurrentOperations(),
    refetchInterval: 5000,
    staleTime: 3000,
  });
}

export function useGameSession(sessionId?: string) {
  return useQuery({
    queryKey: gameKeys.session(sessionId || ""),
    queryFn: () => gamesApi.getSession(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 2000,
  });
}

export function useCalledNumbers(sessionId?: string) {
  return useQuery({
    queryKey: gameKeys.calledNumbers(sessionId || ""),
    queryFn: () => gamesApi.getCalledNumbers(sessionId!),
    enabled: Boolean(sessionId),
    staleTime: 2000,
  });
}
