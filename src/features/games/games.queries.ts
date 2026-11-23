"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { cartelaKeys, commitRegisteredCartelas } from "@/features/cartelas/cartelas.queries";
import { gamesApi } from "./games.api";
import { serverClock } from "./live-state-engine";
import { TIME_CONFIG_DEFAULTS } from "./games.mappers";

export const gameKeys = {
  all: ["games"] as const,
  operations: () => [...gameKeys.all, "operations", "current"] as const,
  session: (id: string) => [...gameKeys.all, "session", id] as const,
  calledNumbers: (id: string) => [...gameKeys.all, "called-numbers", id] as const,
  registrationState: (id: string) => [...gameKeys.all, "registration-state", id] as const,
  chainRounds: (id: string) => [...gameKeys.all, "chain-rounds", id] as const,
  winnerResults: (id: string) => [...gameKeys.all, "winner-results", id] as const,
  timeConfig: () => [...gameKeys.all, "time-config"] as const,
  bigGame: () => [...gameKeys.all, "big-game", "current"] as const,
};

/**
 * Mount once in the app shell: keeps the operations snapshot fresh on lobby-level
 * events. Session-level events are handled by the arena (`useArenaSocketSync`).
 */
export function GamesRealtimeSync(): null {
  const queryClient = useQueryClient();

  useEffect(() => {
    const refreshOps = () => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
    };
    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_FINISHED, refreshOps),
      socketService.on(SOCKET_EVENTS.SESSION_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_CREATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_ENTRY_FEE_UPDATED, refreshOps),
      // Events may have been missed while offline: resync every game query.
      socketService.onReconnect(() => {
        void queryClient.invalidateQueries({ queryKey: gameKeys.all });
        void queryClient.invalidateQueries({ queryKey: cartelaKeys.all });
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [queryClient]);

  return null;
}

/**
 * Polling intervals: realtime events drive updates while the socket is up, so
 * only a slow safety-net poll runs; the fast interval applies while disconnected.
 */
const POLL = {
  operations: { connected: 30_000, disconnected: 5_000 },
  session: { connected: 30_000, disconnected: 5_000 },
  registrationState: { connected: 15_000, disconnected: 4_000 },
  bigGame: { connected: 30_000, disconnected: 8_000 },
} as const;

export function useCurrentOperations() {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.operations(),
    queryFn: async () => {
      const ops = await gamesApi.getCurrentOperations();
      serverClock.syncWithServer(ops.serverNow);
      return ops;
    },
    refetchInterval: isSocketConnected ? POLL.operations.connected : POLL.operations.disconnected,
    staleTime: 2500,
  });
}

export function useGameSession(sessionId?: string, enabled = true) {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.session(sessionId || ""),
    queryFn: () => gamesApi.getSession(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    refetchInterval: isSocketConnected ? POLL.session.connected : POLL.session.disconnected,
    staleTime: 2000,
  });
}

export function useTimeConfig() {
  return useQuery({
    queryKey: gameKeys.timeConfig(),
    queryFn: async () => {
      try {
        return await gamesApi.getTimeConfig();
      } catch {
        return TIME_CONFIG_DEFAULTS;
      }
    },
    staleTime: 5 * 60_000,
    placeholderData: TIME_CONFIG_DEFAULTS,
  });
}

export function useRegistrationStateQuery(sessionId?: string, enabled = true) {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.registrationState(sessionId || ""),
    queryFn: () => gamesApi.getRegistrationState(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    refetchInterval: isSocketConnected
      ? POLL.registrationState.connected
      : POLL.registrationState.disconnected,
    staleTime: 2000,
  });
}

export function useWinnerResultsQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.winnerResults(sessionId || ""),
    queryFn: () => gamesApi.getWinnerResults(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 3000,
  });
}

export function useChainRoundsQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.chainRounds(sessionId || ""),
    queryFn: () => gamesApi.getChainRounds(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 3000,
  });
}

export function useBigGameCurrentQuery() {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.bigGame(),
    queryFn: () => gamesApi.getBigGameCurrent(),
    refetchInterval: isSocketConnected ? POLL.bigGame.connected : POLL.bigGame.disconnected,
    staleTime: 3000,
  });
}

export function useReserveCartelaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      cartelaId,
      cartelaNumber,
    }: {
      sessionId: string;
      cartelaId: string;
      cartelaNumber?: number;
    }) => gamesApi.reserveCartela(sessionId, cartelaId, cartelaNumber),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.registrationState(vars.sessionId) });
    },
  });
}

export function useConfirmReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId: string }) =>
      gamesApi.confirmReservation(reservationId),
    onSuccess: (cartela, vars) =>
      commitRegisteredCartelas(queryClient, vars.sessionId, { add: cartela ? [cartela] : [] }),
  });
}

export function useCancelReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId: string }) =>
      gamesApi.cancelReservation(reservationId),
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.registrationState(vars.sessionId) });
    },
  });
}
