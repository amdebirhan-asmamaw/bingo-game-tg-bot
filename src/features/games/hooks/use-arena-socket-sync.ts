"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { notifyManager, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/use-auth";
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
  parseServerTimestamp,
  parseSessionCartelasUpdated,
  parseSessionPayload,
  payloadSessionId,
  type ChainRoundEvent,
} from "@/lib/socket/socket-payloads";
import { soundEffects } from "@/lib/audio/sound-effects";
import { winnerWindowSoundKey } from "./use-arena-effects";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import { scheduleInvalidation } from "../invalidation-batcher";
import { getClaimStore } from "@/features/claims/claim-store";
import { gamesApi } from "../games.api";
import { gameKeys, TERMINAL_WINNER_SCOPE } from "../games.queries";
import { applySessionCartelaChanges, isTerminalStatus, mergeSessionViews } from "../games.mappers";
import type { GameSession, OperationsSnapshot, SessionRegistrationState } from "../games.types";
import { isStaleChainRoundEvent } from "../chain-round-results";
import { LiveResumeSyncCoordinator, serverClock, type LiveGameAction } from "../live-state-engine";
import { isCompleteWinnerResultForModal } from "../winner-results-display";

/** Poll called numbers this often while the socket is down. */
const DISCONNECTED_POLL_MS = 4_000;

/** False while the Telegram webview is backgrounded (no point polling then). */
export function isPageVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}
/** A ball is "missed" when none arrived over the socket this long after `nextAutoCallAt`. */
const MISSED_BALL_GRACE_MS = 1_500;
/** While balls are missing, re-check this often. */
const MISSED_BALL_RECHECK_MS = 2_500;
/** Consecutive misses on a "connected" socket before treating it as dead. */
const MISSES_BEFORE_RECONNECT = 2;
/** Stop re-checking a stale deadline after this many tries (game was likely paused). */
const MAX_MISSED_BALL_CHECKS = 8;

interface ArenaSocketSyncOptions {
  sessionId: string | undefined;
  /** Optional upcoming `READY` session shown alongside an unowned live session (missed-round split). */
  registrationSessionId?: string | null;
  /** Whether to join `session:<id>` exclusively (leaving `games:public`). Set false during missed-round split. */
  joinRoom?: boolean;
  /** GameCartela ids owned by the player in this session (read through a ref). */
  myCartelaIds: ReadonlySet<string>;
  dispatch: Dispatch<LiveGameAction>;
  /** When the server will auto-call the next ball (null while paused / not playing). */
  nextAutoCallAt?: string | null;
  /** Fired when a chain round ends (inter-round summary + pause). */
  onChainRoundFinished?: (event: ChainRoundEvent) => void;
}

function patchSession(
  queryClient: QueryClient,
  sessionId: string,
  patch: (prev: GameSession) => GameSession,
): void {
  queryClient.setQueryData<GameSession>(gameKeys.session(sessionId), (prev) => (prev ? patch(prev) : prev));
}

function patchOperationsSession(
  queryClient: QueryClient,
  sessionId: string,
  patch: (prev: GameSession) => GameSession,
): void {
  queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), (ops) => {
    if (!ops) return ops;
    const liveGame = ops.liveGame?.id === sessionId ? patch(ops.liveGame) : ops.liveGame;
    const checkingGame = ops.checkingGame?.id === sessionId ? patch(ops.checkingGame) : ops.checkingGame;
    const registrationOpenGame =
      ops.registrationOpenGame?.id === sessionId ? patch(ops.registrationOpenGame) : ops.registrationOpenGame;
    // Untouched snapshot keeps its identity: no re-render for every operations subscriber.
    if (
      liveGame === ops.liveGame &&
      checkingGame === ops.checkingGame &&
      registrationOpenGame === ops.registrationOpenGame
    ) {
      return ops;
    }
    return { ...ops, liveGame, checkingGame, registrationOpenGame };
  });
}

/** Patch the session detail and its operations entry in one notification (one re-render). */
/** Patch one session in its detail cache and the operations snapshot. */
export function patchSessionEverywhere(
  queryClient: QueryClient,
  sessionId: string,
  patch: (prev: GameSession) => GameSession,
): void {
  notifyManager.batch(() => {
    patchSession(queryClient, sessionId, patch);
    patchOperationsSession(queryClient, sessionId, patch);
  });
}

export function applyMetricsToSessionAndRegState(
  queryClient: QueryClient,
  event: {
    sessionId: string;
    prizeAmount: number | null;
    registeredCartelasCount: number | null;
  },
): void {
  if (event.prizeAmount == null && event.registeredCartelasCount == null) return;
  const applyMetrics = (prev: GameSession): GameSession => ({
    ...prev,
    prizeAmount: event.prizeAmount ?? prev.prizeAmount,
    prizePool: event.prizeAmount ?? prev.prizePool,
    registeredCartelasCount: event.registeredCartelasCount ?? prev.registeredCartelasCount,
    registeredCount: event.registeredCartelasCount ?? prev.registeredCount,
  });
  notifyManager.batch(() => {
    patchSessionEverywhere(queryClient, event.sessionId, applyMetrics);
    if (event.registeredCartelasCount != null) {
      queryClient.setQueryData<SessionRegistrationState>(
        gameKeys.registrationState(event.sessionId),
        (prev) =>
          prev && prev.registeredCartelasCount !== event.registeredCartelasCount
            ? { ...prev, registeredCartelasCount: event.registeredCartelasCount! }
            : prev,
      );
    }
  });
}

function upsertSession(queryClient: QueryClient, next: GameSession): void {
  queryClient.setQueryData<GameSession>(gameKeys.session(next.id), (prev) => mergeSessionViews(prev, next) ?? next);
}

/**
 * Owns the realtime lifecycle of one live session:
 * - joins `session:<id>` when authenticated (leaving guests in `games:public`)
 *   unless `joinRoom` is false (missed-round split stays in `games:public` so
 *   both live preview balls and upcoming registration prize/count events arrive);
 * - restores `games:public` on any terminal transition (`FINISHED`, `NO_WINNER`, `CANCELLED`);
 * - keeps called numbers in sync on mount / (re)connect / resume / order gaps;
 * - turns every game event into a reducer action, a cache patch, or a claim-store input.
 */
export function useArenaSocketSync({
  sessionId,
  registrationSessionId = null,
  joinRoom = true,
  myCartelaIds,
  dispatch,
  nextAutoCallAt = null,
  onChainRoundFinished,
}: ArenaSocketSyncOptions) {
  const queryClient = useQueryClient();
  const isConnected = useSocketConnected();
  const { isAuthenticated, user } = useAuth();
  const coordinatorRef = useRef(new LiveResumeSyncCoordinator(750));
  /** Highest ball order already announced (socket or snapshot), 0 before the first snapshot. */
  const lastAnnouncedOrderRef = useRef(0);
  const hasSnapshotRef = useRef(false);
  /** Highest ball order received over the socket: the watchdog's health signal. */
  const socketBallOrderRef = useRef(0);
  const missesRef = useRef(0);

  const latestRef = useRef({
    myCartelaIds,
    onChainRoundFinished,
    currentUserId: user?.id ?? null,
    isAuthenticated,
    registrationSessionId,
    joinRoom,
  });
  useEffect(() => {
    latestRef.current = {
      myCartelaIds,
      onChainRoundFinished,
      currentUserId: user?.id ?? null,
      isAuthenticated,
      registrationSessionId,
      joinRoom,
    };
  });

  const syncSnapshot = useCallback(
    async (force = false) => {
      if (!sessionId || !coordinatorRef.current.tryAcquireLock(force)) return;
      dispatch({ type: "SET_SYNCING", isSyncing: true });
      try {
        const balls = await gamesApi.getCalledNumbers(sessionId);
        dispatch({ type: "RECONCILE_SNAPSHOT", sessionId, balls });
        const newest = balls.reduce<(typeof balls)[number] | null>(
          (top, b) => (!top || b.order > top.order ? b : top),
          null,
        );
        if (newest && newest.order > lastAnnouncedOrderRef.current) {
          // Don't replay a sound for balls that were already on the board when we arrived.
          if (hasSnapshotRef.current) soundEffects.announceBall(newest.letter, newest.number);
          lastAnnouncedOrderRef.current = newest.order;
        }
        hasSnapshotRef.current = true;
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
    lastAnnouncedOrderRef.current = 0;
    hasSnapshotRef.current = false;
    socketBallOrderRef.current = 0;
    missesRef.current = 0;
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
    // Hidden webview: no polling (the resume sync catches up when it is shown again).
    const id = setInterval(() => {
      if (isPageVisible()) void syncSnapshot();
    }, DISCONNECTED_POLL_MS);
    return () => clearInterval(id);
  }, [sessionId, isConnected, syncSnapshot]);

  // Missed-ball watchdog: a "connected" socket in a Telegram webview can be silently dead
  // for up to the heartbeat timeout. If no ball arrives shortly after `nextAutoCallAt`,
  // pull a snapshot (+ fresh session timing); after repeated misses, reconnect.
  useEffect(() => {
    if (!sessionId || !nextAutoCallAt) return;
    const dueMs = Date.parse(nextAutoCallAt);
    if (!Number.isFinite(dueMs)) return;
    const orderAtArm = socketBallOrderRef.current;
    let checks = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const check = () => {
      timer = null;
      if (socketBallOrderRef.current > orderAtArm) return;
      if (!isPageVisible()) {
        // Hidden: a missing ball is expected (Telegram drops the socket). Wait, don't fetch.
        timer = setTimeout(check, MISSED_BALL_RECHECK_MS);
        return;
      }
      checks += 1;
      missesRef.current += 1;
      void syncSnapshot(true);
      void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
      // The next call time is only in the operations snapshot, not in the session detail.
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      if (missesRef.current >= MISSES_BEFORE_RECONNECT && socketService.isConnected()) {
        missesRef.current = 0;
        socketService.forceReconnect();
      }
      if (checks < MAX_MISSED_BALL_CHECKS) timer = setTimeout(check, MISSED_BALL_RECHECK_MS);
    };

    timer = setTimeout(check, Math.max(0, dueMs - serverClock.getSyncedNow()) + MISSED_BALL_GRACE_MS);
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, nextAutoCallAt, syncSnapshot, queryClient]);

  // Room membership: isolated from listener setup so missed-round splits can switch
  // between `games:public` and `session:<id>` without dropping event subscriptions.
  useEffect(() => {
    if (!sessionId || !isAuthenticated) return;
    if (joinRoom) {
      socketService.joinSession(sessionId);
      return () => {
        socketService.leaveSession(sessionId);
      };
    }
    socketService.leaveActiveSessionRoom();
  }, [sessionId, joinRoom, isAuthenticated]);

  // Event handlers: one subscription set per live session (also watches `registrationSessionId`).
  useEffect(() => {
    if (!sessionId) return;
    const claims = getClaimStore(sessionId);
    const activeRegSessionId = () => {
      const regId = latestRef.current.registrationSessionId;
      return regId && regId !== sessionId ? regId : null;
    };
    const isTrackedSession = (id: string | null | undefined): id is string =>
      Boolean(id && (id === sessionId || id === activeRegSessionId()));
    const isOurs = (payload: unknown) => payloadSessionId(payload) === sessionId;
    const isMine = (gameCartelaId: string | null) =>
      gameCartelaId != null && latestRef.current.myCartelaIds.has(gameCartelaId);
    // Shared with GamesRealtimeSync and the big-game sync: one refetch per key per burst.
    const invalidate = (...keys: ReadonlyArray<readonly unknown[]>) => scheduleInvalidation(queryClient, keys);

    let leaveFallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const clearLeaveFallback = () => {
      if (leaveFallbackTimer) {
        clearTimeout(leaveFallbackTimer);
        leaveFallbackTimer = null;
      }
    };

    const onRoundEnded = (deferLeave = false) => {
      invalidate(gameKeys.operations(), gameKeys.bigGame(), cartelaKeys.myCartelas(sessionId), ["wallet"]);
      if (!latestRef.current.joinRoom) return;
      if (deferLeave) {
        // `game:status_changed (FINISHED)` arrives slightly before `game:finished`. Leaving
        // `session:<id>` immediately races with `game:finished` delivery, so wait briefly for
        // `game:finished` before restoring `games:public`.
        if (!leaveFallbackTimer) {
          leaveFallbackTimer = setTimeout(() => {
            leaveFallbackTimer = null;
            socketService.leaveSession(sessionId);
          }, 3_000);
        }
        return;
      }
      clearLeaveFallback();
      // Restore `games:public` so the next READY game's events reach us.
      socketService.leaveSession(sessionId);
    };

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_NUMBER_CALLED, (payload) => {
        const event = parseNumberCalled(payload);
        if (!event || event.sessionId !== sessionId) return;
        serverClock.syncWithServer(event.serverNow);
        if (event.ball.order > socketBallOrderRef.current) socketBallOrderRef.current = event.ball.order;
        missesRef.current = 0;
        dispatch({ type: "ADD_CALLED_BALL", sessionId, ball: event.ball });
        const applyCalledPatch = (prev: GameSession): GameSession => ({
          ...prev,
          status: prev.status === "READY" ? "PLAYING" : prev.status,
          nextAutoCallAt: event.nextAutoCallAt,
          calledNumbersCount: Math.max(prev.calledNumbersCount ?? 0, event.ball.order),
          noWinnerGraceEndsAt: event.noWinnerGraceEndsAt ?? prev.noWinnerGraceEndsAt ?? null,
        });
        patchSessionEverywhere(queryClient, sessionId, applyCalledPatch);

        if (event.ball.order > lastAnnouncedOrderRef.current) {
          lastAnnouncedOrderRef.current = event.ball.order;
          soundEffects.announceBall(event.ball.letter, event.ball.number);
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, (payload) => {
        serverClock.syncWithServer(parseServerTimestamp(payload));
        const next = parseSessionPayload(payload);
        if (!next) return;
        const regId = activeRegSessionId();
        if (regId && next.id === regId) {
          upsertSession(queryClient, next);
          patchOperationsSession(queryClient, regId, (prev) => mergeSessionViews(prev, next) ?? prev);
          invalidate(gameKeys.operations(), gameKeys.registrationState(regId));
          return;
        }
        if (next.id !== sessionId) return;
        upsertSession(queryClient, next);
        if (next.status === "WINNER_WINDOW") {
          dispatch({ type: "WINNER_WINDOW", endsAt: next.winnerWindowEndsAt ?? null });
          invalidate(gameKeys.winnerResults(sessionId), cartelaKeys.myCartelas(sessionId));
        } else if (next.status === "PLAYING") {
          dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: null });
          invalidate(gameKeys.operations(), gameKeys.bigGame());
        } else if (isTerminalStatus(next.status)) {
          dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: null });
          if (next.status === "FINISHED" || next.status === "NO_WINNER") {
            invalidate(
              gameKeys.session(sessionId),
              gameKeys.chainRounds(sessionId),
              gameKeys.chainRoundWinners(sessionId),
              gameKeys.winnerResults(sessionId),
            );
            onRoundEnded(true);
          } else {
            onRoundEnded(false);
          }
        }
      }),

      socketService.on(SOCKET_EVENTS.SESSION_UPDATED, (payload) => {
        serverClock.syncWithServer(parseServerTimestamp(payload));
        const next = parseSessionPayload(payload);
        if (!next) return;
        const regId = activeRegSessionId();
        if (regId && next.id === regId) {
          upsertSession(queryClient, next);
          patchOperationsSession(queryClient, regId, (prev) => mergeSessionViews(prev, next) ?? prev);
          invalidate(gameKeys.operations(), gameKeys.registrationState(regId));
          return;
        }
        if (next.id !== sessionId) return;
        upsertSession(queryClient, next);
        patchOperationsSession(queryClient, sessionId, (prev) => mergeSessionViews(prev, next) ?? prev);
        if (isTerminalStatus(next.status)) {
          if (next.status === "FINISHED" || next.status === "NO_WINNER") {
            invalidate(
              gameKeys.session(sessionId),
              gameKeys.chainRounds(sessionId),
              gameKeys.chainRoundWinners(sessionId),
              gameKeys.winnerResults(sessionId),
            );
            onRoundEnded(true);
          } else {
            onRoundEnded(false);
          }
        }
      }),

      // `bingo_claimed` = received and awaiting review: still undecided, never a win.
      ...[SOCKET_EVENTS.GAME_BINGO_CHECKING, SOCKET_EVENTS.GAME_BINGO_CLAIMED].map((eventName) =>
        socketService.on(eventName, (payload) => {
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
          if (eventName === SOCKET_EVENTS.GAME_BINGO_CLAIMED) {
            invalidate(gameKeys.session(sessionId), gameKeys.operations());
          }
        }),
      ),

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
        if (isMine(event.gameCartelaId) || event.claimAttemptId != null) {
          claims.applyFailed(event);
        }
      }),

      ...[
        SOCKET_EVENTS.GAME_WINNER_WINDOW_STARTED,
        SOCKET_EVENTS.GAME_WINNER_WINDOW_JOINED,
        SOCKET_EVENTS.GAME_BINGO_VALID,
      ].map((eventName) =>
        socketService.on(eventName, (payload) => {
          const event = parseClaimEvent(payload);
          if (!event || event.sessionId !== sessionId) return;
          if (event.winnerWindowEndsAt) {
            soundEffects.playOnce("winner_window", winnerWindowSoundKey(sessionId, event.winnerWindowEndsAt));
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
        serverClock.syncWithServer(parseServerTimestamp(payload));
        const next = parseSessionPayload(payload);
        if (!next || next.id !== sessionId) return;
        const enrichedWinnerResults = next.winnerResults?.map((r) =>
          r.isMine || !isMine(r.gameCartelaId) ? r : { ...r, isMine: true },
        );
        const normalizedNext = enrichedWinnerResults
          ? { ...next, winnerResults: enrichedWinnerResults }
          : next;
        upsertSession(queryClient, normalizedNext);
        patchOperationsSession(queryClient, sessionId, (prev) => mergeSessionViews(prev, normalizedNext) ?? prev);
        const hasCompleteSocketWinners = Boolean(
          enrichedWinnerResults &&
            enrichedWinnerResults.length > 0 &&
            enrichedWinnerResults.every(isCompleteWinnerResultForModal),
        );
        if (enrichedWinnerResults) {
          queryClient.setQueryData(
            gameKeys.winnerResultsScoped(sessionId, TERMINAL_WINNER_SCOPE),
            enrichedWinnerResults,
          );
        }
        // Always refetch session + chain plan/round-winners on terminal finish:
        // public `game:finished` omits `roundResults` and chain round metadata.
        // Only refetch `winnerResults` if socket rows were absent or incomplete.
        invalidate(
          gameKeys.session(sessionId),
          gameKeys.chainRounds(sessionId),
          gameKeys.chainRoundWinners(sessionId),
          ...(!hasCompleteSocketWinners ? [gameKeys.winnerResults(sessionId)] : []),
        );
        onRoundEnded(false);
      }),

      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, (payload) => {
        const event = parseGameCancelled(payload);
        if (!event || event.sessionId !== sessionId) return;
        const applyCancel = (prev: GameSession): GameSession => ({
          ...prev,
          status: "CANCELLED",
          cancelledReason: event.reason ?? prev.cancelledReason ?? null,
          finishedAt: prev.finishedAt ?? new Date(serverClock.getSyncedNow()).toISOString(),
        });
        // Guests have no session detail cache: patch the operations entry too.
        patchSessionEverywhere(queryClient, sessionId, applyCancel);
        onRoundEnded();
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_FINISHED, (payload) => {
        const event = parseChainRound(payload);
        if (!event || event.sessionId !== sessionId) return;
        dispatch({ type: "CHAIN_ROUND_BOUNDARY", round: event.roundIndex });
        const patchChainFinish = (prev: GameSession): GameSession => {
          // Out-of-order delivery must never revive a finished chain (mobile `live_terminal_apply`):
          // the backend sends `chain:round_finished` for non-final rounds only.
          if (isStaleChainRoundEvent(prev, event)) return prev;
          const finishedRound = event.finishedRoundIndex;
          const existingRounds = prev.roundResults ?? [];
          const hasFinishedRound =
            finishedRound != null && existingRounds.some((r) => r.roundIndex === finishedRound);
          const nextRoundResults =
            finishedRound != null && !hasFinishedRound
              ? [
                  ...existingRounds,
                  {
                    roundIndex: finishedRound,
                    prizeAmount: event.roundPrizeAmount ?? prev.roundPrizeAmount ?? 0,
                    outcome: event.winners.length > 0 ? "WON" : "NO_WINNER",
                    state: event.winners.length > 0 ? "WON" : "NO_WINNER",
                    isDecided: true,
                    winners: event.winners.map((w) => ({
                      gameCartelaId: w.cartelaId,
                      cartelaNumber: w.cartelaNumber,
                      amount: w.amount ?? 0,
                      owner: w.owner,
                    })),
                  },
                ]
              : existingRounds;
          return {
            ...prev,
            status: prev.isChainGame ? "PLAYING" : prev.status,
            roundIndex: event.roundIndex ?? prev.roundIndex,
            currentRound: event.roundIndex ?? prev.currentRound,
            roundPrizeAmount: event.roundPrizeAmount ?? prev.roundPrizeAmount,
            roundPausedUntil: event.pausedUntil,
            nextAutoCallAt: null,
            winnerWindowEndsAt: null,
            roundResults: nextRoundResults,
          };
        };
        patchSessionEverywhere(queryClient, sessionId, patchChainFinish);
        latestRef.current.onChainRoundFinished?.(event);
        invalidate(
          gameKeys.session(sessionId),
          gameKeys.chainRounds(sessionId),
          gameKeys.chainRoundWinners(sessionId),
          gameKeys.winnerResults(sessionId),
          cartelaKeys.myCartelas(sessionId),
        );
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_STARTED, (payload) => {
        // CHAIN_GAME plays all rounds inside ONE GameSession: called balls and marked cells
        // are NEVER cleared between rounds — only per-round claims & round metadata advance.
        const event = parseChainRound(payload);
        if (!event || event.sessionId !== sessionId) return;
        claims.resetRound();
        dispatch({ type: "CHAIN_ROUND_BOUNDARY", round: event.roundIndex });
        dispatch({ type: "CLAIM_RESOLVED", gameCartelaId: null });
        dispatch({ type: "WINNER_WINDOW", endsAt: null });
        const patchChainStart = (prev: GameSession): GameSession => isStaleChainRoundEvent(prev, event) ? prev : ({
          ...prev,
          status: prev.isChainGame ? "PLAYING" : prev.status,
          roundIndex: event.roundIndex ?? prev.roundIndex,
          currentRound: event.roundIndex ?? prev.currentRound,
          roundCount: event.roundCount ?? prev.roundCount,
          roundPrizeAmount: event.roundPrizeAmount ?? prev.roundPrizeAmount,
          roundPausedUntil: null,
          winnerWindowEndsAt: null,
        });
        patchSessionEverywhere(queryClient, sessionId, patchChainStart);
        invalidate(
          gameKeys.session(sessionId),
          gameKeys.chainRounds(sessionId),
          gameKeys.chainRoundWinners(sessionId),
          cartelaKeys.myCartelas(sessionId),
        );
      }),

      socketService.on(SOCKET_EVENTS.SESSION_PRIZE_UPDATED, (payload) => {
        const event = parsePrizeUpdated(payload);
        if (!event || !isTrackedSession(event.sessionId)) return;
        applyMetricsToSessionAndRegState(queryClient, event);
      }),

      socketService.on(SOCKET_EVENTS.GAME_OPERATION_UPDATED, (payload) => {
        const event = parseOperationUpdated(payload);
        if (!event || !isTrackedSession(event.sessionId)) return;
        serverClock.syncWithServer(event.serverNow);
        if (event.sessionId !== sessionId) {
          if (event.reason !== "auto_call_changed" && event.reason !== "number_called") {
            invalidate(gameKeys.operations(), gameKeys.session(event.sessionId));
          }
          return;
        }
        if (event.reason === "auto_call_changed") {
          // Usually already applied by game:number_called: keep identity when unchanged.
          patchSession(queryClient, sessionId, (prev) =>
            prev.nextAutoCallAt === event.nextAutoCallAt ? prev : { ...prev, nextAutoCallAt: event.nextAutoCallAt },
          );
        } else if (event.reason !== "number_called") {
          invalidate(gameKeys.session(sessionId));
        }
      }),

      socketService.on(SOCKET_EVENTS.SESSION_CARTELAS_UPDATED, (payload) => {
        const event = parseSessionCartelasUpdated(payload);
        if (!event || !isTrackedSession(event.sessionId)) return;
        const targetId = event.sessionId;
        if (event.prizeAmount != null || event.registeredCartelasCount != null) {
          applyMetricsToSessionAndRegState(queryClient, event);
        }

        const prevReg = queryClient.getQueryData<SessionRegistrationState>(
          gameKeys.registrationState(targetId),
        );
        if (prevReg && event.changes.length > 0) {
          queryClient.setQueryData<SessionRegistrationState>(
            gameKeys.registrationState(targetId),
            applySessionCartelaChanges(
              prevReg,
              event.changes,
              latestRef.current.currentUserId,
              event.registeredCartelasCount,
            ),
          );
          const involvesMe = event.changes.some(
            (c) =>
              latestRef.current.currentUserId &&
              c.actorUserId === latestRef.current.currentUserId &&
              c.owner === "OTHER",
          );
          if (involvesMe) invalidate(cartelaKeys.myCartelas(targetId), ["wallet"]);
          return;
        }
        invalidate(gameKeys.registrationState(targetId));
      }),

      socketService.on(SOCKET_EVENTS.MY_CARTELA_REGISTERED, (payload) => {
        const targetId = payloadSessionId(payload);
        if (!isTrackedSession(targetId) && !isOurs(payload)) return;
        const resolvedId = targetId ?? sessionId;
        const metrics = parsePrizeUpdated(payload);
        if (metrics && (metrics.prizeAmount != null || metrics.registeredCartelasCount != null)) {
          applyMetricsToSessionAndRegState(queryClient, metrics);
        }
        invalidate(
          cartelaKeys.myCartelas(resolvedId),
          gameKeys.registrationState(resolvedId),
          gameKeys.operations(),
          ["wallet"],
        );
      }),
      // wallet:updated is handled app-wide by WalletRealtimeSync.
    ];

    return () => {
      clearLeaveFallback();
      unsubs.forEach((unsub) => unsub());
    };
  }, [sessionId, dispatch, queryClient, syncSnapshot]);

  return { resync: syncSnapshot };
}
