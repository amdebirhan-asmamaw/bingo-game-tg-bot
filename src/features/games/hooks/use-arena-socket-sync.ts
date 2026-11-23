"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { useSocketConnected } from "@/lib/socket/socket-provider";
import {
  parseChainRound,
  parseClaimEvent,
  parseGameCancelled,
  parseNumberCalled,
  parseOperationUpdated,
  parsePrizeUpdated,
  parseSessionPayload,
  payloadSessionId,
} from "@/lib/socket/socket-payloads";
import { soundEffects } from "@/lib/audio/sound-effects";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import { getClaimStore } from "@/features/claims/claim-store";
import { gamesApi } from "../games.api";
import { gameKeys } from "../games.queries";
import { mergeSessionViews } from "../games.mappers";
import type { GameSession } from "../games.types";
import { LiveResumeSyncCoordinator, serverClock, type LiveGameAction } from "../live-state-engine";

/** Poll called numbers this often while the socket is down (mobile parity). */
const DISCONNECTED_POLL_MS = 10_000;

interface ArenaSocketSyncOptions {
  sessionId: string | undefined;
  /** GameCartela ids owned by the player in this session (read through a ref). */
  myCartelaIds: ReadonlySet<string>;
  dispatch: Dispatch<LiveGameAction>;
  /** A chain round restarted: per-round UI state (marks) must reset. */
  onRoundReset: () => void;
}

function patchSession(
  queryClient: QueryClient,
  sessionId: string,
  patch: (prev: GameSession) => GameSession,
): void {
  queryClient.setQueryData<GameSession>(gameKeys.session(sessionId), (prev) => (prev ? patch(prev) : prev));
}

function upsertSession(queryClient: QueryClient, next: GameSession): void {
  queryClient.setQueryData<GameSession>(gameKeys.session(next.id), (prev) => mergeSessionViews(prev, next) ?? next);
}

/**
 * Owns the realtime lifecycle of one live session:
 * - joins the session room once per session, leaves it when the round ends so the
 *   public room (next game) is restored;
 * - keeps called numbers in sync on mount / (re)connect / resume / order gaps, and
 *   polls while disconnected;
 * - turns every game event into a reducer action, a cache patch or a claim-store input.
 */
export function useArenaSocketSync({ sessionId, myCartelaIds, dispatch, onRoundReset }: ArenaSocketSyncOptions) {
  const queryClient = useQueryClient();
  const isConnected = useSocketConnected();
  const coordinatorRef = useRef(new LiveResumeSyncCoordinator(750));

  const latestRef = useRef({ myCartelaIds, onRoundReset });
  useEffect(() => {
    latestRef.current = { myCartelaIds, onRoundReset };
  });

  const syncSnapshot = useCallback(
    async (force = false) => {
      if (!sessionId || !coordinatorRef.current.tryAcquireLock(force)) return;
      dispatch({ type: "SET_SYNCING", isSyncing: true });
      try {
        const balls = await gamesApi.getCalledNumbers(sessionId);
        dispatch({ type: "RECONCILE_SNAPSHOT", sessionId, balls });
      } catch {
        // Backend may be transitioning rounds; the next trigger retries.
      } finally {
        coordinatorRef.current.releaseLock();
        dispatch({ type: "SET_SYNCING", isSyncing: false });
      }
    },
    [sessionId, dispatch],
  );

  // Snapshot on session start, on (re)connect and when the webview resumes.
  useEffect(() => {
    if (!sessionId) return;
    coordinatorRef.current.reset();
    void syncSnapshot(true);
    const unsubStatus = socketService.onStatusChange((connected) => {
      if (connected) void syncSnapshot();
    });
    const handleVisibility = () => {
      if (document.visibilityState === "visible") void syncSnapshot();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      unsubStatus();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [sessionId, syncSnapshot]);

  // Safety net while the socket is down.
  useEffect(() => {
    if (!sessionId || isConnected) return;
    const id = setInterval(() => void syncSnapshot(), DISCONNECTED_POLL_MS);
    return () => clearInterval(id);
  }, [sessionId, isConnected, syncSnapshot]);

  // Room membership + event handlers: one subscription per session.
  useEffect(() => {
    if (!sessionId) return;
    socketService.joinSession(sessionId);
    const claims = getClaimStore(sessionId);
    const isOurs = (payload: unknown) => payloadSessionId(payload) === sessionId;
    const isMine = (gameCartelaId: string | null) =>
      gameCartelaId != null && latestRef.current.myCartelaIds.has(gameCartelaId);
    const invalidate = (...keys: ReadonlyArray<readonly unknown[]>) =>
      keys.forEach((queryKey) => void queryClient.invalidateQueries({ queryKey }));
    let lastAnnouncedOrder = 0;

    const onRoundEnded = () => {
      // Restore `games:public` so the next READY game's events reach us.
      socketService.leaveSession(sessionId);
      invalidate(gameKeys.operations(), cartelaKeys.myCartelas(sessionId), ["wallet"]);
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_NUMBER_CALLED, (payload) => {
        const event = parseNumberCalled(payload);
        if (!event || event.sessionId !== sessionId) return;
        serverClock.syncWithServer(event.serverNow);
        dispatch({ type: "ADD_CALLED_BALL", sessionId, ball: event.ball });
        patchSession(queryClient, sessionId, (prev) => ({
          ...prev,
          nextAutoCallAt: event.nextAutoCallAt,
          calledNumbersCount: Math.max(prev.calledNumbersCount ?? 0, event.ball.order),
        }));
        if (event.ball.order > lastAnnouncedOrder) {
          lastAnnouncedOrder = event.ball.order;
          soundEffects.announceBall(event.ball.letter, event.ball.number);
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, (payload) => {
        const next = parseSessionPayload(payload);
        if (!next || next.id !== sessionId) return;
        upsertSession(queryClient, next);
        if (next.status === "WINNER_WINDOW") {
          dispatch({ type: "WINNER_WINDOW", endsAt: next.winnerWindowEndsAt ?? null });
          invalidate(gameKeys.winnerResults(sessionId), cartelaKeys.myCartelas(sessionId));
        } else if (next.status === "PLAYING") {
          dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: null });
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CHECKING, (payload) => {
        const event = parseClaimEvent(payload);
        if (!event || event.sessionId !== sessionId) return;
        dispatch({
          type: "CLAIM_CHECKING",
          claim: {
            gameCartelaId: event.gameCartelaId,
            cartelaNumber: event.cartelaNumber,
            isMine: isMine(event.gameCartelaId),
          },
        });
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_INVALID, (payload) => {
        const event = parseClaimEvent(payload);
        if (!event || event.sessionId !== sessionId) return;
        dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: event.gameCartelaId });
        if (isMine(event.gameCartelaId)) {
          claims.applyInvalid(event);
          invalidate(cartelaKeys.myCartelas(sessionId));
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CLAIM_FAILED, (payload) => {
        const event = parseClaimEvent(payload);
        if (!event || event.sessionId !== sessionId) return;
        dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: event.gameCartelaId });
        if (isMine(event.gameCartelaId)) claims.applyFailed(event);
      }),

      ...[
        SOCKET_EVENTS.GAME_WINNER_WINDOW_STARTED,
        SOCKET_EVENTS.GAME_WINNER_WINDOW_JOINED,
        SOCKET_EVENTS.GAME_BINGO_VALID,
        SOCKET_EVENTS.GAME_BINGO_CLAIMED,
      ].map((eventName) =>
        socketService.on(eventName, (payload) => {
          const event = parseClaimEvent(payload);
          if (!event || event.sessionId !== sessionId) return;
          if (event.winnerWindowEndsAt) {
            dispatch({ type: "WINNER_WINDOW", endsAt: event.winnerWindowEndsAt });
            patchSession(queryClient, sessionId, (prev) => ({
              ...prev,
              status: prev.status === "PLAYING" || prev.status === "CHECKING" ? "WINNER_WINDOW" : prev.status,
              winnerWindowEndsAt: event.winnerWindowEndsAt,
            }));
          } else {
            dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: event.gameCartelaId });
          }
          if (isMine(event.gameCartelaId)) claims.applyWinner(event);
          invalidate(gameKeys.session(sessionId), gameKeys.winnerResults(sessionId), cartelaKeys.myCartelas(sessionId));
        }),
      ),

      socketService.on(SOCKET_EVENTS.GAME_FINISHED, (payload) => {
        const next = parseSessionPayload(payload);
        if (!next || next.id !== sessionId) return;
        upsertSession(queryClient, next);
        if (next.winnerResults) queryClient.setQueryData(gameKeys.winnerResults(sessionId), next.winnerResults);
        else invalidate(gameKeys.winnerResults(sessionId));
        onRoundEnded();
      }),

      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, (payload) => {
        const event = parseGameCancelled(payload);
        if (!event || event.sessionId !== sessionId) return;
        patchSession(queryClient, sessionId, (prev) => ({
          ...prev,
          status: "CANCELLED",
          cancelledReason: event.reason ?? prev.cancelledReason ?? null,
          finishedAt: prev.finishedAt ?? new Date(serverClock.getSyncedNow()).toISOString(),
        }));
        onRoundEnded();
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_FINISHED, (payload) => {
        const event = parseChainRound(payload);
        if (!event || event.sessionId !== sessionId) return;
        patchSession(queryClient, sessionId, (prev) => ({ ...prev, roundPausedUntil: event.pausedUntil }));
        invalidate(gameKeys.session(sessionId), gameKeys.chainRounds(sessionId), gameKeys.winnerResults(sessionId));
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_STARTED, (payload) => {
        const event = parseChainRound(payload);
        if (!event || event.sessionId !== sessionId) return;
        lastAnnouncedOrder = 0;
        claims.resetRound();
        dispatch({ type: "RESET_ROUND" });
        latestRef.current.onRoundReset();
        patchSession(queryClient, sessionId, (prev) => ({
          ...prev,
          roundIndex: event.roundIndex ?? prev.roundIndex,
          roundPausedUntil: null,
          calledNumbersCount: 0,
        }));
        invalidate(gameKeys.session(sessionId), cartelaKeys.myCartelas(sessionId));
        void syncSnapshot(true);
      }),

      socketService.on(SOCKET_EVENTS.SESSION_PRIZE_UPDATED, (payload) => {
        const event = parsePrizeUpdated(payload);
        if (!event || event.sessionId !== sessionId) return;
        patchSession(queryClient, sessionId, (prev) => ({
          ...prev,
          prizeAmount: event.prizeAmount ?? prev.prizeAmount,
          prizePool: event.prizeAmount ?? prev.prizePool,
          registeredCartelasCount: event.registeredCartelasCount ?? prev.registeredCartelasCount,
          registeredCount: event.registeredCartelasCount ?? prev.registeredCount,
        }));
      }),

      socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, (payload) => {
        const event = parseOperationUpdated(payload);
        if (!event || event.sessionId !== sessionId) return;
        if (event.reason === "auto_call_changed") {
          patchSession(queryClient, sessionId, (prev) => ({ ...prev, nextAutoCallAt: event.nextAutoCallAt }));
        } else if (event.reason !== "number_called") {
          invalidate(gameKeys.session(sessionId));
        }
      }),

      socketService.on(SOCKET_EVENTS.SESSION_CARTELAS_UPDATED, (payload) => {
        if (!isOurs(payload)) return;
        invalidate(gameKeys.registrationState(sessionId));
      }),

      socketService.on(SOCKET_EVENTS.MY_CARTELA_REGISTERED, (payload) => {
        if (!isOurs(payload)) return;
        invalidate(cartelaKeys.myCartelas(sessionId), ["wallet"]);
      }),
      // wallet:updated is handled app-wide by WalletRealtimeSync.
    ];

    return () => {
      socketService.leaveSession(sessionId);
      unsubs.forEach((unsub) => unsub());
    };
  }, [sessionId, dispatch, queryClient, syncSnapshot]);

  return { resync: syncSnapshot };
}
