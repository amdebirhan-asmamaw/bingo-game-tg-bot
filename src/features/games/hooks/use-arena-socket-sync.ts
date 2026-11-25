"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { socketService } from "@/lib/socket/socket-service";
import {
  SOCKET_EVENTS,
  type CartelasUpdatedPayload,
  type GameStatusChangedPayload,
} from "@/lib/socket/socket-events";
import { soundEffects } from "@/lib/audio/sound-effects";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import { gamesApi, normalizeWinnerResult } from "../games.api";
import { gameKeys } from "../games.queries";
import type {
  GameSession,
  OperationsSnapshot,
  SessionRegistrationState,
  SessionWinnerResult,
} from "../games.types";
import {
  LiveResumeSyncCoordinator,
  serverClock,
  type CalledBall,
  type LiveGameAction,
} from "../live-state-engine";

export interface ArenaWinnerInfo {
  isOpen: boolean;
  winners: SessionWinnerResult[];
  isChainRound?: boolean;
  roundIndex?: number;
  pauseEndsAt?: string | null;
}

interface ArenaSocketSyncOptions {
  sessionId: string | undefined;
  currentUserId: string | null | undefined;
  status: string | undefined;
  prizePool: number | undefined;
  highestOrder: number;
  syncGapDetected: boolean;
  winnerWindowFallbackSeconds?: number;
  dispatch: Dispatch<LiveGameAction>;
  onWinner: (info: ArenaWinnerInfo) => void;
}

interface SessionScoped {
  sessionId?: string;
  id?: string;
}

const DISCONNECTED_BALL_POLL_MS = 2_500;
const ACTIVE_PLAYING_STATUSES = new Set(["PLAYING", "CHECKING", "WINNER_WINDOW"]);

export function useArenaSocketSync({
  sessionId,
  currentUserId,
  status,
  prizePool,
  highestOrder,
  syncGapDetected,
  winnerWindowFallbackSeconds = 10,
  dispatch,
  onWinner,
}: ArenaSocketSyncOptions) {
  const queryClient = useQueryClient();
  const t = useTranslations();
  const coordinatorRef = useRef(new LiveResumeSyncCoordinator(750));

  const latestRef = useRef({
    currentUserId,
    status,
    prizePool,
    highestOrder,
    winnerWindowFallbackSeconds,
    t,
    onWinner,
  });
  useEffect(() => {
    latestRef.current = {
      currentUserId,
      status,
      prizePool,
      highestOrder,
      winnerWindowFallbackSeconds,
      t,
      onWinner,
    };
  });

  const syncSnapshot = useCallback(async () => {
    if (!sessionId || !coordinatorRef.current.tryAcquireLock()) return;
    dispatch({ type: "SET_SYNCING", isSyncing: true });
    try {
      const balls = await gamesApi.getCalledNumbers(sessionId);
      if (Array.isArray(balls)) {
        dispatch({
          type: "RECONCILE_SNAPSHOT",
          sessionId,
          status: latestRef.current.status || "PLAYING",
          balls,
        });
      }
    } catch {
      // Backend may be transitioning rounds; next trigger retries.
    } finally {
      coordinatorRef.current.releaseLock();
      dispatch({ type: "SET_SYNCING", isSyncing: false });
    }
  }, [sessionId, dispatch]);

  // Snapshot on session start, on (re)connect, visibility resume, and fallback poll while disconnected.
  useEffect(() => {
    if (!sessionId) return;
    void syncSnapshot();

    let fallbackInterval: ReturnType<typeof setInterval> | null = null;
    const ensureFallbackPoll = (connected: boolean) => {
      if (connected) {
        if (fallbackInterval) {
          clearInterval(fallbackInterval);
          fallbackInterval = null;
        }
      } else if (!fallbackInterval) {
        fallbackInterval = setInterval(() => {
          const st = latestRef.current.status || "";
          if (ACTIVE_PLAYING_STATUSES.has(st)) {
            void syncSnapshot();
          }
        }, DISCONNECTED_BALL_POLL_MS);
      }
    };

    const unsubStatus = socketService.onStatusChange((connected) => {
      ensureFallbackPoll(connected);
      if (connected) void syncSnapshot();
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible") void syncSnapshot();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (fallbackInterval) clearInterval(fallbackInterval);
      unsubStatus();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [sessionId, syncSnapshot]);

  // A missing call order means we dropped an event: reconcile from server.
  useEffect(() => {
    if (syncGapDetected) void syncSnapshot();
  }, [syncGapDetected, syncSnapshot]);

  // Room membership + event handlers: one stable subscription per session.
  useEffect(() => {
    if (!sessionId) return;
    socketService.joinSession(sessionId);

    const forThisSession = (payload: unknown) => {
      const p = payload as SessionScoped | null;
      const targetId = p?.sessionId || p?.id;
      return !targetId || targetId === sessionId;
    };
    const invalidateWallet = () => void queryClient.invalidateQueries({ queryKey: ["wallet"] });

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_NUMBER_CALLED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          number: number;
          letter: string;
          order?: number;
          callOrder?: number;
          createdAt?: string;
          nextAutoCallAt?: string | null;
          autoCallEnabled?: boolean;
          noWinnerGraceEndsAt?: string | null;
        };
        const ball: CalledBall = {
          number: Number(p.number),
          letter: String(p.letter || ""),
          order: Number(p.order ?? p.callOrder ?? latestRef.current.highestOrder + 1),
          calledAt: p.createdAt,
        };
        dispatch({
          type: "ADD_CALLED_BALL",
          sessionId,
          ball,
          nextAutoCallAt: p.nextAutoCallAt,
          autoCallEnabled: p.autoCallEnabled,
          noWinnerGraceEndsAt: p.noWinnerGraceEndsAt,
        });
        soundEffects.announceBall(ball.letter, ball.number, `${sessionId}:${ball.order}`);
      }),

      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as GameStatusChangedPayload;
        const nextStatus = p.newStatus || p.status;
        if (nextStatus) {
          dispatch({ type: "SET_STATUS", status: nextStatus });
          if (nextStatus === "PLAYING") {
            void soundEffects.playSound("game_start", { dedupeKey: `start:${sessionId}` });
          } else if (nextStatus === "WINNER_WINDOW") {
            void soundEffects.playSound("winner_window", { dedupeKey: `ww:${sessionId}` });
          }
        }
        if (
          p.winnerWindowEndsAt !== undefined ||
          p.nextAutoCallAt !== undefined ||
          p.roundPausedUntil !== undefined
        ) {
          dispatch({
            type: "PATCH_TIMING",
            winnerWindowEndsAt: p.winnerWindowEndsAt,
            nextAutoCallAt: p.nextAutoCallAt,
            roundPausedUntil: p.roundPausedUntil,
          });
        }
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CHECKING, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { cartelaNumber?: number; userId?: string };
        const label = p.cartelaNumber ? `Card #${p.cartelaNumber}` : "a player";
        dispatch({
          type: "SET_CHECKING",
          isChecking: true,
          claimant: label,
          cartelaNumber: p.cartelaNumber ?? null,
        });
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CLAIMED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { userId?: string; cartelaNumber?: number };
        if (p.userId && p.userId === latestRef.current.currentUserId) {
          toast.info(
            p.cartelaNumber
              ? `Bingo claim submitted for Card #${p.cartelaNumber}. Verifying...`
              : "Bingo claim submitted. Verifying...",
          );
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_VALID, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          userId?: string;
          gameCartelaId?: string;
          cartelaNumber?: number;
          matchedPattern?: string;
        };
        dispatch({ type: "SET_CHECKING", isChecking: false });
        if (p.gameCartelaId && p.cartelaNumber) {
          dispatch({
            type: "ADD_WINNER_WINDOW_ENTRY",
            entry: {
              gameCartelaId: p.gameCartelaId,
              cartelaNumber: p.cartelaNumber,
              isMine: Boolean(p.userId && p.userId === latestRef.current.currentUserId),
              matchedPattern: p.matchedPattern ?? null,
            },
          });
        }
        void soundEffects.playSound("bingo_valid", { dedupeKey: `valid:${sessionId}:${p.gameCartelaId || ""}` });
        void queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(sessionId) });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_INVALID, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          userId?: string;
          gameCartelaId?: string;
          cartelaNumber?: number;
          reason?: string;
          reasonCode?: string;
          nextAutoCallAt?: string | null;
        };
        dispatch({ type: "SET_CHECKING", isChecking: false });
        if (p.nextAutoCallAt !== undefined) {
          dispatch({ type: "PATCH_TIMING", nextAutoCallAt: p.nextAutoCallAt });
        }
        // Only toast and mark cartela blocked for the claiming player!
        const isMe = Boolean(p.userId && p.userId === latestRef.current.currentUserId);
        if (isMe) {
          if (p.gameCartelaId) {
            dispatch({
              type: "MARK_CARTELA_BLOCKED",
              info: {
                gameCartelaId: p.gameCartelaId,
                cartelaNumber: p.cartelaNumber,
                reason: p.reason ?? null,
                reasonCode: p.reasonCode ?? null,
              },
            });
          }
          toast.error(p.reason || latestRef.current.t("claimInvalid"));
          void queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(sessionId) });
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CLAIM_FAILED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          userId?: string;
          retryAllowed?: boolean;
          reasonCode?: string;
          nextAutoCallAt?: string | null;
        };
        dispatch({ type: "SET_CHECKING", isChecking: false });
        if (p.nextAutoCallAt !== undefined) {
          dispatch({ type: "PATCH_TIMING", nextAutoCallAt: p.nextAutoCallAt });
        }
        if (p.userId && p.userId === latestRef.current.currentUserId) {
          toast.error(
            p.retryAllowed
              ? "Bingo claim could not be verified — you may tap Bingo again."
              : "Bingo claim failed.",
          );
        }
      }),

      socketService.on(SOCKET_EVENTS.GAME_WINNER_WINDOW_STARTED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          winnerWindowEndsAt?: string;
          endsAt?: string;
          durationMs?: number;
          userId?: string;
          gameCartelaId?: string;
          cartelaNumber?: number;
          matchedPattern?: string;
        };
        const fallbackMs = latestRef.current.winnerWindowFallbackSeconds * 1000;
        const endsAt =
          p.winnerWindowEndsAt ||
          p.endsAt ||
          new Date(serverClock.getSyncedNow() + (p.durationMs ?? fallbackMs)).toISOString();
        dispatch({
          type: "START_WINNER_WINDOW",
          endsAt,
          entry:
            p.gameCartelaId && p.cartelaNumber
              ? {
                  gameCartelaId: p.gameCartelaId,
                  cartelaNumber: p.cartelaNumber,
                  isMine: Boolean(p.userId && p.userId === latestRef.current.currentUserId),
                  matchedPattern: p.matchedPattern ?? null,
                }
              : undefined,
        });
        void soundEffects.playSound("winner_window", { dedupeKey: `ww:${sessionId}` });
      }),

      socketService.on(SOCKET_EVENTS.GAME_WINNER_WINDOW_JOINED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          userId?: string;
          gameCartelaId?: string;
          cartelaNumber?: number;
          matchedPattern?: string;
        };
        if (p.gameCartelaId && p.cartelaNumber) {
          dispatch({
            type: "ADD_WINNER_WINDOW_ENTRY",
            entry: {
              gameCartelaId: p.gameCartelaId,
              cartelaNumber: p.cartelaNumber,
              isMine: Boolean(p.userId && p.userId === latestRef.current.currentUserId),
              matchedPattern: p.matchedPattern ?? null,
            },
          });
        }
      }),

      socketService.on(SOCKET_EVENTS.SESSION_CARTELAS_UPDATED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as CartelasUpdatedPayload;
        // Apply incremental changes directly to registrationState cache if available
        if (Array.isArray(p.changes) && p.changes.length > 0) {
          queryClient.setQueryData<SessionRegistrationState>(
            gameKeys.registrationState(sessionId),
            (prev) => {
              if (!prev) return prev;
              const regMap = new Map(prev.registeredCartelasSummary.map((r) => [r.cartelaId, r]));
              const resMap = new Map(prev.reservedCartelasSummary.map((r) => [r.cartelaId, r]));
              const uid = latestRef.current.currentUserId;

              for (const change of p.changes!) {
                const isMine = Boolean(uid && change.ownerUserId === uid);
                if (change.action === "REGISTERED") {
                  resMap.delete(change.cartelaId);
                  regMap.set(change.cartelaId, {
                    cartelaId: change.cartelaId,
                    cartelaNumber: change.cartelaNumber ?? 0,
                    owner: isMine ? "ME" : "OTHER",
                  });
                } else if (change.action === "RESERVED") {
                  resMap.set(change.cartelaId, {
                    cartelaId: change.cartelaId,
                    cartelaNumber: change.cartelaNumber ?? 0,
                    owner: isMine ? "RESERVED_ME" : "RESERVED_OTHER",
                    expiresAt: change.expiresAt ?? null,
                  });
                } else if (change.action === "RELEASED" || change.action === "EXPIRED") {
                  resMap.delete(change.cartelaId);
                }
              }

              const registeredCartelasSummary = Array.from(regMap.values());
              const reservedCartelasSummary = Array.from(resMap.values());
              return {
                ...prev,
                registeredCartelasSummary,
                reservedCartelasSummary,
                registeredCartelaIds: registeredCartelasSummary.map((r) => r.cartelaId),
                registeredCartelasCount:
                  p.registeredCartelasCount ?? registeredCartelasSummary.length,
                reservedCartelasCount: reservedCartelasSummary.length,
              };
            },
          );
        } else {
          void queryClient.invalidateQueries({ queryKey: gameKeys.registrationState(sessionId) });
        }
      }),

      socketService.on(SOCKET_EVENTS.SESSION_PRIZE_UPDATED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { prizeAmount?: string | number; registeredCartelasCount?: number };
        const nextPrize = p.prizeAmount != null ? Number(p.prizeAmount) : undefined;
        const patchSession = (sess: GameSession | null | undefined): GameSession | null | undefined => {
          if (!sess || sess.id !== sessionId) return sess;
          return {
            ...sess,
            ...(nextPrize !== undefined ? { prizePool: nextPrize, prizeAmount: nextPrize } : {}),
            ...(p.registeredCartelasCount !== undefined
              ? {
                  registeredCartelasCount: p.registeredCartelasCount,
                  registeredCount: p.registeredCartelasCount,
                }
              : {}),
          };
        };
        queryClient.setQueryData<GameSession>(gameKeys.session(sessionId), (prev) =>
          patchSession(prev) ?? prev,
        );
        queryClient.setQueryData<OperationsSnapshot>(gameKeys.operations(), (prev) =>
          prev
            ? {
                ...prev,
                liveGame: patchSession(prev.liveGame),
                registrationOpenGame: patchSession(prev.registrationOpenGame),
                checkingGame: patchSession(prev.checkingGame),
                bigGame: patchSession(prev.bigGame),
              }
            : prev,
        );
      }),

      socketService.on(SOCKET_EVENTS.MY_CARTELA_REGISTERED, (payload) => {
        if (!forThisSession(payload)) return;
        void queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.registrationState(sessionId) });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.GAME_FINISHED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          winnerResults?: unknown[];
          winners?: unknown[];
        };
        const rawWinners = Array.isArray(p.winnerResults)
          ? p.winnerResults
          : Array.isArray(p.winners)
            ? p.winners
            : [];
        const normalized = rawWinners.map(normalizeWinnerResult);
        if (normalized.length > 0) {
          latestRef.current.onWinner({ isOpen: true, winners: normalized });
        } else {
          // Fetch authoritative winnerResults if socket payload omitted them
          void gamesApi
            .getWinnerResults(sessionId)
            .then((fetched) => {
              if (fetched.length > 0) {
                latestRef.current.onWinner({ isOpen: true, winners: fetched });
              }
            })
            .catch(() => {});
        }
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.bigGame() });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.GAME_CANCELLED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { cancelledReason?: string | null };
        dispatch({ type: "SET_CANCELLED", reason: p.cancelledReason ?? null });
        toast.info(
          p.cancelledReason === "no_players"
            ? "Round closed — no players joined."
            : "Game round was cancelled. Any entry fees have been refunded.",
        );
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_FINISHED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          finishedRoundIndex?: number;
          pausedUntil?: string | null;
          winners?: unknown[];
          winnerResults?: unknown[];
        };
        dispatch({ type: "CHAIN_ROUND_FINISHED", pausedUntil: p.pausedUntil ?? null });
        const rawWinners = Array.isArray(p.winnerResults)
          ? p.winnerResults
          : Array.isArray(p.winners)
            ? p.winners
            : [];
        if (rawWinners.length > 0) {
          latestRef.current.onWinner({
            isOpen: true,
            winners: rawWinners.map(normalizeWinnerResult),
            isChainRound: true,
            roundIndex: p.finishedRoundIndex,
            pauseEndsAt: p.pausedUntil ?? null,
          });
        }
        void queryClient.invalidateQueries({ queryKey: gameKeys.chainRounds(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.CHAIN_ROUND_STARTED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { roundIndex?: number };
        dispatch({ type: "CHAIN_ROUND_STARTED" });
        void soundEffects.playSound("game_start", {
          dedupeKey: `chain-start:${sessionId}:${p.roundIndex ?? ""}`,
        });
        void queryClient.invalidateQueries({ queryKey: gameKeys.chainRounds(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      }),
    ];

    return () => {
      socketService.leaveSession(sessionId);
      unsubs.forEach((unsub) => unsub());
    };
  }, [sessionId, dispatch, queryClient]);

  return { syncSnapshot };
}
