"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { gamesApi } from "./games.api";

export const gameKeys = {
  all: ["games"] as const,
  operations: () => [...gameKeys.all, "operations", "current"] as const,
  session: (id: string) => [...gameKeys.all, "session", id] as const,
  calledNumbers: (id: string) => [...gameKeys.all, "called-numbers", id] as const,
  registrationState: (id: string) => [...gameKeys.all, "registration-state", id] as const,
  chainRounds: (id: string) => [...gameKeys.all, "chain-rounds", id] as const,
  bigGame: () => [...gameKeys.all, "big-game", "current"] as const,
};

export function useCurrentOperations() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const refreshOps = () => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SESSION_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_CREATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_STATUS_CHANGED, refreshOps),
    ];

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [queryClient]);

  return useQuery({
    queryKey: gameKeys.operations(),
    queryFn: () => gamesApi.getCurrentOperations(),
    refetchInterval: 5000,
    staleTime: 2500,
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

export function useRegistrationStateQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.registrationState(sessionId || ""),
    queryFn: () => gamesApi.getRegistrationState(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    refetchInterval: 4000,
    staleTime: 2000,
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
  return useQuery({
    queryKey: gameKeys.bigGame(),
    queryFn: () => gamesApi.getBigGameCurrent(),
    refetchInterval: 8000,
    staleTime: 3000,
  });
}

export function useReserveCartelaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      cartelaId,
      preserveOtherReservations,
    }: {
      sessionId: string;
      cartelaId: string;
      preserveOtherReservations?: boolean;
    }) => gamesApi.reserveCartela(sessionId, cartelaId, preserveOtherReservations),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: gameKeys.registrationState(vars.sessionId),
      });
    },
  });
}

export function useConfirmReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId: string }) =>
      gamesApi.confirmReservation(reservationId),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: gameKeys.registrationState(vars.sessionId),
      });
      void queryClient.invalidateQueries({ queryKey: ["cartelas"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

export function useCancelReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId: string }) =>
      gamesApi.cancelReservation(reservationId),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({
        queryKey: gameKeys.registrationState(vars.sessionId),
      });
    },
  });
}
