"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS, type OperationUpdatedPayload } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import { DEFAULT_TIMING_CONFIG, gamesApi } from "./games.api";
import type { OperationsSnapshot } from "./games.types";

export const gameKeys = {
  all: ["games"] as const,
  timeConfig: () => [...gameKeys.all, "time-config"] as const,
  displayConfig: () => [...gameKeys.all, "display-config"] as const,
  operations: () => [...gameKeys.all, "operations", "current"] as const,
  session: (id: string) => [...gameKeys.all, "session", id] as const,
  calledNumbers: (id: string) => [...gameKeys.all, "called-numbers", id] as const,
  registrationState: (id: string) => [...gameKeys.all, "registration-state", id] as const,
  chainRounds: (id: string) => [...gameKeys.all, "chain-rounds", id] as const,
  winnerResults: (id: string) => [...gameKeys.all, "winner-results", id] as const,
  roundWinners: (id: string) => [...gameKeys.all, "round-winners", id] as const,
  bigGame: () => [...gameKeys.all, "big-game", "current"] as const,
  bigGameRoundWinners: (slotId: string) =>
    [...gameKeys.all, "big-game", "round-winners", slotId] as const,
};

/** Mount once in the app shell: syncs game operations on realtime events and reconnects. */
export function GamesRealtimeSync(): null {
  const queryClient = useQueryClient();

  useEffect(() => {
    const refreshOps = () => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      void queryClient.invalidateQueries({ queryKey: gameKeys.bigGame() });
    };

    const handleOperationUpdated = (raw: unknown) => {
      const payload = (raw ?? null) as OperationUpdatedPayload | null;
      // Lean auto-call updates only need an in-place cache patch, avoiding an extra HTTP refetch every ball!
      if (payload?.updatedReason === "auto_call_changed" && payload.sessionId) {
        queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), (prev) => {
          if (!prev) return prev;
          const patch = (sess: OperationsSnapshot["liveGame"]) => {
            if (!sess || sess.id !== payload.sessionId) return sess;
            return {
              ...sess,
              autoCallEnabled: payload.autoCallEnabled ?? sess.autoCallEnabled,
              nextAutoCallAt:
                payload.nextAutoCallAt !== undefined
                  ? payload.nextAutoCallAt
                  : sess.nextAutoCallAt,
            };
          };
          return {
            ...prev,
            liveGame: patch(prev.liveGame),
            checkingGame: patch(prev.checkingGame),
            bigGame: patch(prev.bigGame),
            bigGameLiveElsewhere: patch(prev.bigGameLiveElsewhere),
          };
        });
        return;
      }
      refreshOps();
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, handleOperationUpdated),
      socketService.on(SOCKET_EVENTS.GAME_FINISHED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, refreshOps),
      socketService.on(SOCKET_EVENTS.SESSION_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_CREATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_ENTRY_FEE_UPDATED, refreshOps),
      socketService.onReconnect(() => {
        void queryClient.invalidateQueries({ queryKey: gameKeys.all });
      }),
    ];
    return () => unsubs.forEach((unsub) => unsub());
  }, [queryClient]);

  return null;
}

const POLL = {
  operations: { connected: 30_000, disconnected: 5_000 },
  registrationState: { connected: 15_000, disconnected: 4_000 },
  bigGame: { connected: 30_000, disconnected: 8_000 },
} as const;

export function useGameTimeConfigQuery() {
  return useQuery({
    queryKey: gameKeys.timeConfig(),
    queryFn: () => gamesApi.getTimeConfig(),
    staleTime: 5 * 60_000,
    placeholderData: DEFAULT_TIMING_CONFIG,
  });
}

export function useAppDisplayConfigQuery() {
  return useQuery({
    queryKey: gameKeys.displayConfig(),
    queryFn: () => gamesApi.getDisplayConfig(),
    staleTime: 2 * 60_000,
    placeholderData: { bigGamePromotionCardEnabled: true },
  });
}

export function useCurrentOperations() {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.operations(),
    queryFn: () => gamesApi.getCurrentOperations(),
    refetchInterval: isSocketConnected ? POLL.operations.connected : POLL.operations.disconnected,
    staleTime: 2500,
  });
}

export function useGameSession(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.session(sessionId || ""),
    queryFn: () => gamesApi.getSession(sessionId!),
    enabled: Boolean(sessionId) && enabled,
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

export function useChainRoundsQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.chainRounds(sessionId || ""),
    queryFn: () => gamesApi.getChainRounds(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 3000,
  });
}

export function useWinnerResultsQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.winnerResults(sessionId || ""),
    queryFn: () => gamesApi.getWinnerResults(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 5000,
  });
}

export function useRoundWinnersQuery(sessionId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.roundWinners(sessionId || ""),
    queryFn: () => gamesApi.getRoundWinners(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 5000,
  });
}

export function useBigGameCurrentQuery(enabled = true) {
  const isSocketConnected = useSocketConnected();
  const { data: session, status } = useSession();
  const isAuthenticated = status === "authenticated" && Boolean(session?.authenticated);

  return useQuery({
    queryKey: gameKeys.bigGame(),
    queryFn: () => gamesApi.getBigGameCurrent(),
    enabled: enabled && isAuthenticated,
    refetchInterval: isSocketConnected ? POLL.bigGame.connected : POLL.bigGame.disconnected,
    staleTime: 3000,
  });
}

export function useBigGameRoundWinnersQuery(slotId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.bigGameRoundWinners(slotId || ""),
    queryFn: () => gamesApi.getBigGameRoundWinners(slotId!),
    enabled: Boolean(slotId) && enabled,
    staleTime: 10_000,
  });
}

export function useReserveCartelaMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      slotId,
      cartelaId,
      preserveOtherReservations,
    }: {
      sessionId?: string;
      slotId?: string;
      cartelaId: string;
      preserveOtherReservations?: boolean;
    }) =>
      sessionId
        ? gamesApi.reserveCartela(sessionId, cartelaId, preserveOtherReservations)
        : gamesApi.reserveSlotCartela(slotId!, cartelaId, preserveOtherReservations),
    onSuccess: (_data, vars) => {
      if (vars.sessionId) {
        void queryClient.invalidateQueries({
          queryKey: gameKeys.registrationState(vars.sessionId),
        });
      }
    },
  });
}

export function useReserveCartelasBulkMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      sessionId,
      slotId,
      cartelaIds,
    }: {
      sessionId?: string;
      slotId?: string;
      cartelaIds: string[];
    }) =>
      sessionId
        ? gamesApi.reserveCartelasBulk(sessionId, cartelaIds)
        : gamesApi.reserveSlotCartelasBulk(slotId!, cartelaIds),
    onSuccess: (_data, vars) => {
      if (vars.sessionId) {
        void queryClient.invalidateQueries({
          queryKey: gameKeys.registrationState(vars.sessionId),
        });
      }
    },
  });
}

export function useConfirmReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId?: string }) =>
      gamesApi.confirmReservation(reservationId),
    onSuccess: (_data, vars) => {
      if (vars.sessionId) {
        void queryClient.invalidateQueries({
          queryKey: gameKeys.registrationState(vars.sessionId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["cartelas"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet"] });
    },
  });
}

export function useCancelReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reservationId }: { reservationId: string; sessionId?: string }) =>
      gamesApi.cancelReservation(reservationId),
    onSuccess: (_data, vars) => {
      if (vars.sessionId) {
        void queryClient.invalidateQueries({
          queryKey: gameKeys.registrationState(vars.sessionId),
        });
      }
    },
  });
}
