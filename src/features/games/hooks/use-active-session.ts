"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/use-auth";
import { useCurrentOperations, useGameSession } from "../games.queries";
import {
  findSessionInOperations,
  isTerminalStatus,
  mergeSessionViews,
  pickActiveSession,
} from "../games.mappers";
import type { GameSession, OperationsSnapshot } from "../games.types";
import { useRerenderAt } from "./use-server-now";

export interface ActiveSessionResult {
  session: GameSession | null;
  operations: OperationsSnapshot | undefined;
  /** Server-clock time at the last deadline re-render; pass to pure phase resolvers. */
  nowMs: number;
  isLoading: boolean;
  /** Leave a finished/cancelled session now (follow mode only): moves to the next game. */
  advance: (finishedSessionId: string) => void;
}

/**
 * Finished sessions the player has moved past. Module-level so it survives the
 * `/play/:id` → `/play` navigation: operations keeps reporting a finished game as
 * `liveGame` during the server's review hold, and it must not be shown again.
 */
const dismissedSessionIds = new Set<string>();

export function dismissFinishedSession(sessionId: string): void {
  dismissedSessionIds.add(sessionId);
}

function pickFollowCandidate(operations: OperationsSnapshot | undefined): GameSession | null {
  const pick = pickActiveSession(operations);
  if (pick && !dismissedSessionIds.has(pick.id)) return pick;
  const reg = operations?.registrationOpenGame ?? null;
  return reg && !dismissedSessionIds.has(reg.id) ? reg : null;
}

/**
 * Resolves the session the arena shows.
 *
 * - With `sessionIdProp` (deep link `/play/:id`): always that session — never
 *   another game's status (fixes cross-session mixing).
 * - Without it: follows `/games/operations/current` (live → checking → registration),
 *   but keeps a finished/cancelled session on screen until `advance` is called by the
 *   post-game countdown (`useNextGameCountdown`) or the player's Continue, like mobile.
 */
export function useActiveSession(
  sessionIdProp?: string,
  sessionOverride?: GameSession | null,
): ActiveSessionResult {
  const { isAuthenticated } = useAuth();
  const { data: operations, isLoading: opsLoading } = useCurrentOperations();

  const [, setDismissVersion] = useState(0);
  const candidateId = sessionIdProp ?? pickFollowCandidate(operations)?.id ?? null;
  const [followedId, setFollowedId] = useState<string | null>(candidateId);

  const sessionId = sessionOverride?.id ?? sessionIdProp ?? followedId ?? candidateId;
  // Session detail is JWT-only; guests (spectators) rely on the operations entry or override.
  const { data: detail, isLoading: detailLoading } = useGameSession(sessionId ?? undefined, isAuthenticated);
  const fromOpsOrOverride =
    sessionOverride && sessionOverride.id === sessionId
      ? sessionOverride
      : sessionId
        ? findSessionInOperations(operations, sessionId)
        : null;
  const matchingDetail = detail && detail.id === sessionId ? detail : null;
  // Same inputs → same object: memoized children don't re-render on unrelated renders.
  const session = useMemo(
    () => mergeSessionViews(fromOpsOrOverride, matchingDetail),
    [fromOpsOrOverride, matchingDetail],
  );

  const nowMs = useRerenderAt([
    session?.scheduledStartAt,
    session?.roundPausedUntil,
    session?.winnerWindowEndsAt,
    session?.noWinnerGraceEndsAt,
  ]);

  // Follow the operations pick, except away from a finished round still on screen: its
  // review ends only through `advance` (the post-game countdown or Continue), which
  // honours the review hold and an open winners sheet.
  // (State adjusted during render: React's "store info from previous renders" pattern.)
  if (!sessionIdProp && !sessionOverride && candidateId !== followedId) {
    const dismissed = session != null && dismissedSessionIds.has(session.id);
    const holding = !dismissed && session != null && isTerminalStatus(session.status);
    const followedStillLive =
      !dismissed && session != null && !isTerminalStatus(session.status) && candidateId == null;
    if (!holding && !followedStillLive) setFollowedId(candidateId);
  }

  const advance = useCallback((finishedSessionId: string) => {
    dismissFinishedSession(finishedSessionId);
    setDismissVersion((v) => v + 1);
  }, []);

  return {
    advance,
    session,
    operations,
    nowMs,
    isLoading:
      !session && (opsLoading || (isAuthenticated && Boolean(sessionId) && detailLoading)),
  };
}
