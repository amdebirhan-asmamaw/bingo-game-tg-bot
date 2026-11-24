"use client";

import { useState } from "react";
import { useAuth } from "@/features/auth/use-auth";
import { useCurrentOperations, useGameSession, useTimeConfig } from "../games.queries";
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
}

function reviewHoldUntil(session: GameSession | null, displaySeconds: number): string | null {
  if (!session || !isTerminalStatus(session.status)) return null;
  const anchor = session.finishedAt ?? session.updatedAt;
  if (!anchor) return null;
  const anchorMs = new Date(anchor).getTime();
  return Number.isFinite(anchorMs) ? new Date(anchorMs + displaySeconds * 1000).toISOString() : null;
}

/**
 * Resolves the session the arena shows.
 *
 * - With `sessionIdProp` (deep link `/play/:id`): always that session — never
 *   another game's status (fixes cross-session mixing).
 * - Without it: follows `/games/operations/current` (live → checking → registration),
 *   but keeps a finished/cancelled session on screen for `finishedResultDisplaySeconds`
 *   before moving on, like the mobile app.
 */
export function useActiveSession(
  sessionIdProp?: string,
  sessionOverride?: GameSession | null,
): ActiveSessionResult {
  const { isAuthenticated } = useAuth();
  const { data: operations, isLoading: opsLoading } = useCurrentOperations();
  const { data: timeConfig } = useTimeConfig();
  const displaySeconds = timeConfig?.finishedResultDisplaySeconds ?? 60;

  const candidateId = sessionIdProp ?? pickActiveSession(operations)?.id ?? null;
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
  const session = mergeSessionViews(
    fromOpsOrOverride,
    detail && detail.id === sessionId ? detail : null,
  );

  const holdUntil = reviewHoldUntil(session, displaySeconds);
  const nowMs = useRerenderAt([
    holdUntil,
    session?.scheduledStartAt,
    session?.roundPausedUntil,
    session?.winnerWindowEndsAt,
    session?.noWinnerGraceEndsAt,
  ]);

  // Follow the operations pick unless we're holding a finished round on screen.
  // (State adjusted during render: React's "store info from previous renders" pattern.)
  if (!sessionIdProp && !sessionOverride && candidateId !== followedId) {
    const holding = holdUntil != null && nowMs < new Date(holdUntil).getTime();
    const followedStillLive = session != null && !isTerminalStatus(session.status) && candidateId == null;
    if (!holding && !followedStillLive) setFollowedId(candidateId);
  }

  return {
    session,
    operations,
    nowMs,
    isLoading:
      !session && (opsLoading || (isAuthenticated && Boolean(sessionId) && detailLoading)),
  };
}
