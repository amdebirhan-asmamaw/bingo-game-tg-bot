"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { gameKeys } from "../games.queries";
import type { GameSession } from "../games.types";
import { useRerenderAt } from "./use-server-now";

/** Re-check backoff once a closing deadline passed without the server's next state. */
export const CLOSING_RECONCILE_BACKOFF_MS = [800, 1_500, 3_000, 5_000, 8_000] as const;

export type ClosingStall = "winnerWindow" | "noWinnerGrace" | "chainPause" | null;

function passed(iso: string | null | undefined, nowMs: number): boolean {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) && ms <= nowMs;
}

/**
 * Which server transition is overdue: a closing deadline is in the past but the
 * session still shows the phase it should have left.
 */
export function resolveClosingStall(
  session: Pick<GameSession, "status" | "isChainGame" | "roundPausedUntil" | "noWinnerGraceEndsAt" | "nextAutoCallAt">,
  winnerWindowEndsAt: string | null | undefined,
  nowMs: number,
): ClosingStall {
  if (session.status === "WINNER_WINDOW" && passed(winnerWindowEndsAt, nowMs)) return "winnerWindow";
  if (session.status !== "PLAYING") return null;
  if (passed(session.noWinnerGraceEndsAt, nowMs)) return "noWinnerGrace";
  if (session.isChainGame && passed(session.roundPausedUntil, nowMs) && !session.nextAutoCallAt) return "chainPause";
  return null;
}

/**
 * Mobile `_enterFinishedReviewFromExpiredWindow`: socket events are hints, so when a
 * winner window / final-claim grace / chain pause runs out and the follow-up event
 * hasn't arrived, pull the authoritative state with a short backoff instead of
 * waiting for the 30s safety poll. Holds off while a claim is still being checked.
 */
export function useClosingReconcile({
  session,
  winnerWindowEndsAt,
  claimChecking,
  resyncBalls,
}: {
  session: GameSession;
  winnerWindowEndsAt: string | null | undefined;
  claimChecking: boolean;
  resyncBalls: () => void;
}): ClosingStall {
  const queryClient = useQueryClient();
  const nowMs = useRerenderAt([winnerWindowEndsAt, session.noWinnerGraceEndsAt, session.roundPausedUntil]);
  const stall = claimChecking ? null : resolveClosingStall(session, winnerWindowEndsAt, nowMs);
  const sessionId = session.id;

  useEffect(() => {
    if (!stall) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      void queryClient.invalidateQueries({ queryKey: gameKeys.session(sessionId) });
      void queryClient.invalidateQueries({ queryKey: gameKeys.operations() });
      if (stall === "winnerWindow") void queryClient.invalidateQueries({ queryKey: gameKeys.winnerResults(sessionId) });
      if (stall === "chainPause") resyncBalls();
      const delay = CLOSING_RECONCILE_BACKOFF_MS[Math.min(attempt, CLOSING_RECONCILE_BACKOFF_MS.length - 1)];
      attempt += 1;
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, CLOSING_RECONCILE_BACKOFF_MS[0]);
    return () => clearTimeout(timer);
  }, [stall, sessionId, queryClient, resyncBalls]);

  return stall;
}
