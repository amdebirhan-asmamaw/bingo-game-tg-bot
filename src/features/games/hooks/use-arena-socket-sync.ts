"use client";

import { useCallback, useEffect, useRef, type Dispatch } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { soundEffects } from "@/lib/audio/sound-effects";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import { gamesApi } from "../games.api";
import { gameKeys } from "../games.queries";
import {
  LiveResumeSyncCoordinator,
  type CalledBall,
  type LiveGameAction,
} from "../live-state-engine";

export interface ArenaWinnerInfo {
  isOpen: boolean;
  name?: string;
  prize?: number;
  cartelaNumber?: number;
  matrix?: number[][];
  winningIndices?: number[];
}

interface ArenaSocketSyncOptions {
  sessionId: string | undefined;
  /** Latest values read by event handlers; changes never re-subscribe. */
  status: string | undefined;
  prizePool: number | undefined;
  highestOrder: number;
  syncGapDetected: boolean;
  dispatch: Dispatch<LiveGameAction>;
  onWinner: (info: ArenaWinnerInfo) => void;
}

interface SessionScoped {
  sessionId?: string;
}

/**
 * Owns the live-round realtime lifecycle for one session:
 * joins the socket room once per session (not once per called ball), keeps the
 * called-number snapshot in sync on mount / connect / resume / order gaps, and
 * translates game events into reducer actions.
 */
export function useArenaSocketSync({
  sessionId,
  status,
  prizePool,
  highestOrder,
  syncGapDetected,
  dispatch,
  onWinner,
}: ArenaSocketSyncOptions) {
  const queryClient = useQueryClient();
  const t = useTranslations();
  const coordinatorRef = useRef(new LiveResumeSyncCoordinator(750));

  // Handlers read the latest values through this ref so the subscription stays stable.
  const latestRef = useRef({ status, prizePool, highestOrder, t, onWinner });
  useEffect(() => {
    latestRef.current = { status, prizePool, highestOrder, t, onWinner };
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
      // Backend may be transitioning rounds; the next trigger retries.
    } finally {
      coordinatorRef.current.releaseLock();
      dispatch({ type: "SET_SYNCING", isSyncing: false });
    }
  }, [sessionId, dispatch]);

  // Snapshot on session start, on (re)connect and when the webview resumes.
  useEffect(() => {
    if (!sessionId) return;
    void syncSnapshot();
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

  // A missing call order means we dropped an event: reconcile from the server.
  useEffect(() => {
    if (syncGapDetected) void syncSnapshot();
  }, [syncGapDetected, syncSnapshot]);

  // Room membership + event handlers: one subscription per session.
  useEffect(() => {
    if (!sessionId) return;
    socketService.joinSession(sessionId);
    const forThisSession = (payload: unknown) => {
      const p = payload as SessionScoped | null;
      return !p?.sessionId || p.sessionId === sessionId;
    };
    const invalidateWallet = () => void queryClient.invalidateQueries({ queryKey: ["wallet"] });

    const unsubs = [
      socketService.on(SOCKET_EVENTS.GAME_NUMBER_CALLED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { number: number; letter: string; callOrder?: number; order?: number };
        const ball: CalledBall = {
          number: Number(p.number),
          letter: String(p.letter || ""),
          order: Number(p.callOrder ?? p.order ?? latestRef.current.highestOrder + 1),
        };
        dispatch({ type: "ADD_CALLED_BALL", sessionId, ball });
        soundEffects.announceBall(ball.letter, ball.number);
      }),

      socketService.on(SOCKET_EVENTS.GAME_STATUS_CHANGED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { newStatus?: string; status?: string };
        const nextStatus = p.newStatus || p.status;
        if (nextStatus) {
          dispatch({ type: "SET_STATUS", status: nextStatus });
          if (nextStatus === "PLAYING") void soundEffects.playSound("game_start");
          else if (nextStatus === "WINNER_WINDOW") void soundEffects.playSound("winner_window");
        }
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_CHECKING, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { claimantName?: string };
        dispatch({ type: "SET_CHECKING", isChecking: true, claimant: p.claimantName || "Player" });
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_VALID, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          winnerName?: string;
          prizeAmount?: number;
          cartelaNumber?: number;
          matrix?: number[][];
          winningIndices?: number[];
        };
        dispatch({ type: "SET_CHECKING", isChecking: false });
        latestRef.current.onWinner({
          isOpen: true,
          name: p.winnerName || "Lucky Player",
          prize: p.prizeAmount ?? latestRef.current.prizePool,
          cartelaNumber: p.cartelaNumber,
          matrix: p.matrix,
          winningIndices: p.winningIndices,
        });
        void soundEffects.playSound("winner_window");
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.GAME_BINGO_INVALID, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { reason?: string; message?: string };
        dispatch({ type: "SET_CHECKING", isChecking: false });
        const errMsg = p.reason || p.message || latestRef.current.t("claimInvalid");
        toast.error(errMsg);
      }),

      socketService.on(SOCKET_EVENTS.GAME_WINNER_WINDOW_STARTED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as { endsAt?: string; durationMs?: number };
        const endsAt = p.endsAt || new Date(Date.now() + (p.durationMs ?? 10_000)).toISOString();
        dispatch({ type: "START_WINNER_WINDOW", endsAt });
        void soundEffects.playSound("winner_window");
      }),

      socketService.on(SOCKET_EVENTS.SESSION_CARTELAS_UPDATED, (payload) => {
        if (!forThisSession(payload)) return;
        void queryClient.invalidateQueries({ queryKey: cartelaKeys.available(sessionId) });
        void queryClient.invalidateQueries({ queryKey: gameKeys.registrationState(sessionId) });
      }),

      socketService.on(SOCKET_EVENTS.MY_CARTELA_REGISTERED, (payload) => {
        if (!forThisSession(payload)) return;
        void queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(sessionId) });
        invalidateWallet();
      }),

      socketService.on(SOCKET_EVENTS.GAME_FINISHED, (payload) => {
        if (!forThisSession(payload)) return;
        const p = payload as {
          winners?: Array<{
            winnerName: string;
            prizeAmount: number;
            cartelaNumber: number;
            matrix?: number[][];
            winningIndices?: number[];
          }>;
        };
        const primary = p.winners?.[0];
        if (primary) {
          latestRef.current.onWinner({
            isOpen: true,
            name: primary.winnerName,
            prize: primary.prizeAmount,
            cartelaNumber: primary.cartelaNumber,
            matrix: primary.matrix,
            winningIndices: primary.winningIndices,
          });
        }
        void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
        invalidateWallet();
      }),
      // wallet:updated is handled app-wide by WalletRealtimeSync.
    ];

    return () => {
      socketService.leaveSession(sessionId);
      unsubs.forEach((unsub) => unsub());
    };
  }, [sessionId, dispatch, queryClient]);
}
