"use client";

import { useEffect, useRef, useState } from "react";
import { useTimeConfig } from "../games.queries";
import { isTerminalStatus } from "../games.mappers";
import type { GameSession, OperationsSnapshot } from "../games.types";
import { resolveAdvanceDeadline, resolveNextSession } from "../next-game-advance";
import { serverClock } from "../live-state-engine";
import { useSecondsUntil } from "./use-server-now";

export interface NextGameCountdown {
  /** Whole seconds until auto-advance; 0 once due. Meaningless while not terminal. */
  secondsLeft: number;
  /** Where to go next; null while the next game is not open yet. */
  nextSession: GameSession | null;
  isTerminal: boolean;
}

/**
 * Post-game hold (mobile `LiveReviewController.scheduleAdvanceToNextGame`): show the
 * result for `finishedResultDisplaySeconds`, then call `onAdvance` as soon as a next
 * game exists. `onAdvance` fires at most once per finished session.
 */
export function useNextGameCountdown(
  session: GameSession,
  operations: OperationsSnapshot | undefined,
  onAdvance?: (finishedSessionId: string) => void,
): NextGameCountdown {
  const { data: timeConfig } = useTimeConfig();
  const displaySeconds = timeConfig?.finishedResultDisplaySeconds ?? 60;
  const isTerminal = isTerminalStatus(session.status);
  const [firstSeenMs] = useState(() => serverClock.getSyncedNow());
  const deadline = isTerminal ? resolveAdvanceDeadline(session, displaySeconds, firstSeenMs) : null;
  const secondsLeft = useSecondsUntil(deadline);
  const nextSession = isTerminal ? resolveNextSession(session, operations) : null;

  const firedRef = useRef<string | null>(null);
  const due = isTerminal && deadline != null && secondsLeft === 0 && nextSession != null;
  useEffect(() => {
    if (!due || !onAdvance || firedRef.current === session.id) return;
    firedRef.current = session.id;
    onAdvance(session.id);
  }, [due, onAdvance, session.id]);

  return { secondsLeft, nextSession, isTerminal };
}
