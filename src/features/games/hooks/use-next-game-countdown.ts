"use client";

import { useEffect, useRef } from "react";
import { useTimeConfig } from "../games.queries";
import { isTerminalStatus } from "../games.mappers";
import type { GameSession, OperationsSnapshot } from "../games.types";
import { markTerminalSeen, resolveAdvanceDeadline, resolveNextSession } from "../next-game-advance";
import { serverClock } from "../live-state-engine";
import { useSecondsUntil } from "./use-server-now";

export interface NextGameCountdown {
  /** Whole seconds until auto-advance; 0 once due. Meaningless while not terminal. */
  secondsLeft: number;
  /** Where to go next; null while the next game is not open yet. */
  nextSession: GameSession | null;
  isTerminal: boolean;
}

/** After the player closes the winners sheet, give them a moment before moving on. */
const RESUME_AFTER_PAUSE_MS = 3_000;

/**
 * Post-game hold (mobile `LiveReviewController.scheduleAdvanceToNextGame`): show the
 * result for `finishedResultDisplaySeconds` from when the game ended, then call
 * `onAdvance` once a next game exists. While `paused` (winners sheet open) it never
 * advances. `onAdvance` fires at most once per finished session.
 */
export function useNextGameCountdown(
  session: GameSession,
  operations: OperationsSnapshot | undefined,
  onAdvance?: (finishedSessionId: string) => void,
  paused = false,
): NextGameCountdown {
  const { data: timeConfig } = useTimeConfig();
  const displaySeconds = timeConfig?.finishedResultDisplaySeconds ?? 60;
  const isTerminal = isTerminalStatus(session.status);
  const terminalSeenMs = isTerminal ? markTerminalSeen(session.id, serverClock.getSyncedNow()) : 0;
  const deadline = isTerminal ? resolveAdvanceDeadline(session, displaySeconds, terminalSeenMs) : null;
  const secondsLeft = useSecondsUntil(deadline);
  const nextSession = isTerminal ? resolveNextSession(session, operations) : null;

  const firedRef = useRef<string | null>(null);
  const wasPausedRef = useRef(false);
  useEffect(() => {
    if (paused) wasPausedRef.current = true;
  }, [paused]);
  const due = isTerminal && deadline != null && secondsLeft === 0 && nextSession != null && !paused;
  useEffect(() => {
    if (!due || !onAdvance || firedRef.current === session.id) return;
    const delay = wasPausedRef.current ? RESUME_AFTER_PAUSE_MS : 0;
    const id = setTimeout(() => {
      firedRef.current = session.id;
      onAdvance(session.id);
    }, delay);
    return () => clearTimeout(id);
  }, [due, onAdvance, session.id]);

  return { secondsLeft, nextSession, isTerminal };
}
