"use client";

import { scheduleInvalidation } from "./invalidation-batcher";
import { liveStaleTime } from "@/lib/tanstack-query/live-stale-time";
import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import { getLocalNotificationPreferences } from "@/features/notifications/notification-preferences";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { parseOperationUpdated, parsePrizeUpdated, parseSessionCartelasUpdated } from "@/lib/socket/socket-payloads";
import { useInSessionRoom, useSocketConnected } from "@/lib/socket/socket-provider";
import { commitRegisteredCartelas } from "@/features/cartelas/cartelas.queries";
import { gamesApi } from "./games.api";
import { serverClock } from "./live-state-engine";
import { TIME_CONFIG_DEFAULTS } from "./games.mappers";
import type { GameSession, OperationsSnapshot, SessionRegistrationState } from "./games.types";

export const gameKeys = {
  all: ["games"] as const,
  operations: () => [...gameKeys.all, "operations", "current"] as const,
  session: (id: string) => [...gameKeys.all, "session", id] as const,
  calledNumbers: (id: string) => [...gameKeys.all, "called-numbers", id] as const,
  registrationState: (id: string) => [...gameKeys.all, "registration-state", id] as const,
  chainRounds: (id: string) => [...gameKeys.all, "chain-rounds", id] as const,
  /** Prefix (no scope) matches every scope of a session — use it to invalidate. */
  chainRoundWinners: (id: string) => [...gameKeys.all, "chain-round-winners", id] as const,
  /**
   * Scope round-winners per lifecycle phase (`live` vs `terminal`) so [R1, R2]
   * fetched during Round 2–3 play never pre-populates terminal Round 3 review.
   */
  chainRoundWinnersScoped: (id: string, scope: string) =>
    [...gameKeys.all, "chain-round-winners", id, scope] as const,
  /** Prefix (no scope) matches every scope of a session — use it to invalidate. */
  winnerResults: (id: string) => [...gameKeys.all, "winner-results", id] as const,
  /**
   * One cache entry per scope: `live` (winner window / final result) or `round:<n>`
   * (a finished chain round). Rows fetched mid-window must never feed a later
   * round's popup.
   */
  winnerResultsScoped: (id: string, scope: string) => [...gameKeys.all, "winner-results", id, scope] as const,
  timeConfig: () => [...gameKeys.all, "time-config"] as const,
  displayConfig: () => [...gameKeys.all, "display-config"] as const,
  bigGame: () => [...gameKeys.all, "big-game", "current"] as const,
  bigGameSlotWinners: (slotId: string) =>
    [...gameKeys.all, "big-game", "slot-winners", slotId] as const,
};

/** Operation updates that only move ball timing: no snapshot refetch needed. */
export const CHEAP_OPERATION_REASONS: ReadonlySet<string> = new Set(["auto_call_changed", "number_called"]);

function patchOperationsTiming(
  queryClient: QueryClient,
  sessionId: string,
  nextAutoCallAt: string | null,
): void {
  queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), (ops) => {
    if (!ops) return ops;
    const patch = (game: GameSession | null): GameSession | null =>
      game && game.id === sessionId && game.nextAutoCallAt !== nextAutoCallAt ? { ...game, nextAutoCallAt } : game;
    const liveGame = patch(ops.liveGame);
    const checkingGame = patch(ops.checkingGame);
    const registrationOpenGame = patch(ops.registrationOpenGame);
    return liveGame === ops.liveGame &&
      checkingGame === ops.checkingGame &&
      registrationOpenGame === ops.registrationOpenGame
      ? ops
      : { ...ops, liveGame, checkingGame, registrationOpenGame };
  });
}

function patchOperationsMetrics(
  queryClient: QueryClient,
  sessionId: string,
  prizeAmount: number | null,
  registeredCartelasCount: number | null,
): boolean {
  let matched = false;
  queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), (ops) => {
    if (!ops) return ops;
    const patch = (game: GameSession | null): GameSession | null => {
      if (!game || game.id !== sessionId) return game;
      matched = true;
      const nextPrize = prizeAmount ?? game.prizeAmount;
      const nextCount = registeredCartelasCount ?? game.registeredCartelasCount;
      if (nextPrize === game.prizeAmount && nextCount === game.registeredCartelasCount) return game;
      return {
        ...game,
        prizeAmount: nextPrize,
        prizePool: nextPrize ?? game.prizePool,
        registeredCartelasCount: nextCount,
        registeredCount: nextCount ?? game.registeredCount,
      };
    };
    const liveGame = patch(ops.liveGame);
    const checkingGame = patch(ops.checkingGame);
    const registrationOpenGame = patch(ops.registrationOpenGame);
    if (
      liveGame === ops.liveGame &&
      checkingGame === ops.checkingGame &&
      registrationOpenGame === ops.registrationOpenGame
    ) {
      return ops;
    }
    return { ...ops, liveGame, checkingGame, registrationOpenGame };
  });
  if (registeredCartelasCount != null) {
    queryClient.setQueryData<SessionRegistrationState>(
      gameKeys.registrationState(sessionId),
      (prev) =>
        prev && prev.registeredCartelasCount !== registeredCartelasCount
          ? { ...prev, registeredCartelasCount }
          : prev,
    );
  }
  return matched;
}

/**
 * Mount once in the app shell: keeps the operations snapshot fresh on lobby-level
 * events. Session-level events are handled by the arena (`useArenaSocketSync`).
 */
export function GamesRealtimeSync(): null {
  const t = useTranslations();
  const queryClient = useQueryClient();
  const notifiedRoundRef = useRef<string | null>(null);

  useEffect(() => {
    // Transitions arrive as bursts (status_changed + finished + operation_updated). The
    // shared batcher turns the whole burst, across every game hook, into one refetch per key.
    const scheduleRefresh = (includeBigGame: boolean) =>
      scheduleInvalidation(
        queryClient,
        includeBigGame ? [gameKeys.operations(), gameKeys.bigGame()] : [gameKeys.operations()],
      );
    // Listeners get the event payload as their argument: never forward it as a flag.
    const refreshOps = () => scheduleRefresh(true);
    const refreshOpsOnly = () => scheduleRefresh(false);
    const onMetricsEvent = (raw: unknown, isCartelaEvent: boolean) => {
      const parsed = isCartelaEvent ? parseSessionCartelasUpdated(raw) : parsePrizeUpdated(raw);
      if (!parsed) {
        refreshOpsOnly();
        return;
      }
      const patched = patchOperationsMetrics(
        queryClient,
        parsed.sessionId,
        parsed.prizeAmount,
        parsed.registeredCartelasCount,
      );
      if (!patched) refreshOpsOnly();
    };
    const onStatusChanged = (raw: unknown) => {
      refreshOps();
      const payload = (raw && typeof raw === "object" ? raw : null) as {
        sessionId?: string;
        id?: string;
        status?: string;
        message?: string;
      } | null;
      const status = typeof payload?.status === "string" ? payload.status.toUpperCase() : "";
      const sid = payload?.sessionId ?? payload?.id ?? null;
      if (
        status === "READY" &&
        sid &&
        notifiedRoundRef.current !== sid &&
        getLocalNotificationPreferences().newRoundAlert &&
        typeof window !== "undefined" &&
        !window.location.pathname.includes("/play")
      ) {
        notifiedRoundRef.current = sid;
        const msg = payload?.message || t("toastNewRoundOpen");
        toast.info(msg);
      }
    };
    // The backend emits `game:operation_updated` (reason `auto_call_changed`) after
    // EVERY ball. Refetching the operations snapshot for it cost one or two HTTP
    // round trips per ball; patch the timing in place instead.
    const onOperationUpdated = (raw: unknown) => {
      const event = parseOperationUpdated(raw);
      if (event && CHEAP_OPERATION_REASONS.has(event.reason ?? "")) {
        if (event.sessionId) patchOperationsTiming(queryClient, event.sessionId, event.nextAutoCallAt);
        return;
      }
      refreshOps();
    };
    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, onOperationUpdated),
      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, onStatusChanged),
      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, refreshOps),
      socketService.on(SOCKET_EVENTS.GAME_FINISHED, refreshOps),
      socketService.on(SOCKET_EVENTS.SESSION_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SESSION_PRIZE_UPDATED, (raw) => onMetricsEvent(raw, false)),
      socketService.on(SOCKET_EVENTS.SESSION_CARTELAS_UPDATED, (raw) => onMetricsEvent(raw, true)),
      socketService.on(SOCKET_EVENTS.SLOT_CREATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_STATUS_CHANGED, refreshOps),
      socketService.on(SOCKET_EVENTS.SLOT_ENTRY_FEE_UPDATED, refreshOps),
      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_STARTED, refreshOpsOnly),
      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_FINISHED, refreshOpsOnly),
      socketService.on(SOCKET_EVENTS.MY_CARTELA_REGISTERED, refreshOpsOnly),
      // Reconnect resync: handled once for the whole app by `ReconnectResync`.
    ];
    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [queryClient, t]);

  return null;
}

/**
 * Polling intervals: realtime events drive updates while the socket is up (plus the
 * missed-ball watchdog and one reconnect resync), so only a slow safety-net poll runs.
 * Inside a `session:<id>` room players leave `games:public` on the backend and miss
 * lobby events, so operations / big game poll a bit faster there (20s) to surface the
 * next game. Every refetch re-renders the arena, so these stay as slow as is safe.
 */
const POLL = {
  operations: {
    connectedPublic: 60_000,
    connectedInSession: 20_000,
    missedOverlap: 10_000,
    disconnected: 5_000,
  },
  session: { connected: 60_000, disconnected: 5_000 },
  registrationState: { connected: 30_000, missedOverlap: 10_000, disconnected: 4_000 },
  bigGame: { connectedPublic: 60_000, connectedInSession: 20_000, disconnected: 8_000 },
} as const;

export function useCurrentOperations() {
  const isSocketConnected = useSocketConnected();
  const inSessionRoom = useInSessionRoom();
  const refetchInterval = !isSocketConnected
    ? POLL.operations.disconnected
    : inSessionRoom
      ? POLL.operations.connectedInSession
      : POLL.operations.connectedPublic;

  return useQuery({
    queryKey: gameKeys.operations(),
    queryFn: async () => {
      const ops = await gamesApi.getCurrentOperations();
      serverClock.syncWithServer(ops.serverNow);
      return ops;
    },
    refetchInterval: (query) => {
      const ops = query.state.data;
      if (
        isSocketConnected &&
        ops?.liveGame &&
        ops?.registrationOpenGame &&
        ops.liveGame.id !== ops.registrationOpenGame.id
      ) {
        return POLL.operations.missedOverlap;
      }
      return refetchInterval;
    },
    staleTime: liveStaleTime(isSocketConnected, 2500),
  });
}

export function useGameSession(sessionId?: string, enabled = true) {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.session(sessionId || ""),
    queryFn: () => gamesApi.getSession(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    refetchInterval: isSocketConnected ? POLL.session.connected : POLL.session.disconnected,
    staleTime: liveStaleTime(isSocketConnected, 2000),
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

export function useRegistrationStateQuery(sessionId?: string, enabled = true, fastOverlapPoll = false) {
  const isSocketConnected = useSocketConnected();
  return useQuery({
    queryKey: gameKeys.registrationState(sessionId || ""),
    queryFn: () => gamesApi.getRegistrationState(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    refetchInterval: !isSocketConnected
      ? POLL.registrationState.disconnected
      : fastOverlapPoll
        ? POLL.registrationState.missedOverlap
        : POLL.registrationState.connected,
    staleTime: liveStaleTime(isSocketConnected, 2000),
  });
}

export const LIVE_WINNER_SCOPE = "live";
export const TERMINAL_WINNER_SCOPE = "terminal";

export function useWinnerResultsQuery(sessionId?: string, enabled = true, scope: string = LIVE_WINNER_SCOPE) {
  return useQuery({
    queryKey: gameKeys.winnerResultsScoped(sessionId || "", scope),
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

export function useDisplayConfig() {
  return useQuery({
    queryKey: gameKeys.displayConfig(),
    queryFn: async () => {
      try {
        return await gamesApi.getDisplayConfig();
      } catch {
        return { bigGameAnnouncementEnabled: true, winnerPhoneDisplayMode: "MASKED" };
      }
    },
    staleTime: 5 * 60_000,
    placeholderData: { bigGameAnnouncementEnabled: true, winnerPhoneDisplayMode: "MASKED" },
  });
}

export function useChainRoundWinnersQuery(
  sessionId?: string,
  enabled = true,
  scope: string = LIVE_WINNER_SCOPE,
) {
  const queryKey =
    scope === TERMINAL_WINNER_SCOPE
      ? gameKeys.chainRoundWinnersScoped(sessionId || "", scope)
      : gameKeys.chainRoundWinners(sessionId || "");
  return useQuery({
    queryKey,
    queryFn: () => gamesApi.getChainRoundWinners(sessionId!),
    enabled: Boolean(sessionId) && enabled,
    staleTime: 3_000,
  });
}

export function useBigGameCurrentQuery(enabled = true) {
  const { isAuthenticated } = useAuth();
  const isSocketConnected = useSocketConnected();
  const inSessionRoom = useInSessionRoom();
  const isQueryEnabled = isAuthenticated && enabled;
  const refetchInterval = !isSocketConnected
    ? POLL.bigGame.disconnected
    : inSessionRoom
      ? POLL.bigGame.connectedInSession
      : POLL.bigGame.connectedPublic;

  return useQuery({
    queryKey: gameKeys.bigGame(),
    queryFn: () => gamesApi.getBigGameCurrent(),
    enabled: isQueryEnabled,
    refetchInterval: isQueryEnabled ? refetchInterval : false,
    staleTime: 2500,
  });
}

export function useBigGameSlotRoundWinnersQuery(slotId?: string, enabled = true) {
  return useQuery({
    queryKey: gameKeys.bigGameSlotWinners(slotId || ""),
    queryFn: () => gamesApi.getBigGameSlotRoundWinners(slotId!),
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
      cartelaNumber,
    }: {
      sessionId: string;
      slotId?: string | null;
      cartelaId: string;
      cartelaNumber?: number;
    }) => gamesApi.reserveCartela(sessionId, cartelaId, cartelaNumber, slotId),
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
