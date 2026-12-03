"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/use-auth";
import { gameKeys, useCurrentOperations, useGameSession } from "../games.queries";
import {
  findSessionInOperations,
  isTerminalStatus,
  mergeSessionViews,
  pickActiveSession,
} from "../games.mappers";
import type { GameSession, GameStatus, OperationsSnapshot } from "../games.types";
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

/** Max time to wait for terminal confirmation once a live session disappears from operations. */
export const MISSING_LIVE_TERMINAL_GRACE_MS = 12_000;

const LIVE_IN_PROGRESS_STATUSES: ReadonlySet<GameStatus> = new Set([
  "PLAYING",
  "CHECKING",
  "WINNER_WINDOW",
]);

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
 * Pure switch gate for follow mode:
 * - holds a terminal session until `advance` marks it dismissed;
 * - holds an in-progress live session (`PLAYING` / `CHECKING` / `WINNER_WINDOW`) that just
 *   dropped out of `operations` (e.g. Round 3 finished and `operations/current` opened the
 *   next `READY` game before `sessions/:id` or `game:finished` settled), unless the grace
 *   timeout expired.
 */
export function shouldHoldFollowedSession({
  session,
  candidateId,
  dismissed,
  missingFromOps,
  missingGraceTimedOut,
}: {
  session: Pick<GameSession, "id" | "status"> | null | undefined;
  candidateId: string | null;
  dismissed: boolean;
  missingFromOps: boolean;
  missingGraceTimedOut: boolean;
}): boolean {
  if (!session || dismissed) return false;
  if (isTerminalStatus(session.status)) return true;
  if (candidateId == null) return true;
  if (LIVE_IN_PROGRESS_STATUSES.has(session.status) && missingFromOps && !missingGraceTimedOut) {
    return true;
  }
  return false;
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
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const { data: operations, isLoading: opsLoading } = useCurrentOperations();

  const [, setDismissVersion] = useState(0);
  const candidateId = sessionIdProp ?? pickFollowCandidate(operations)?.id ?? null;
  const [followedId, setFollowedId] = useState<string | null>(candidateId);
  const [retainedSession, setRetainedSession] = useState<GameSession | null>(null);
  const [prevLiveMerged, setPrevLiveMerged] = useState<GameSession | null>(null);
  const [missingGraceTimedOutForId, setMissingGraceTimedOutForId] = useState<string | null>(null);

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
  const liveMerged = useMemo(
    () => mergeSessionViews(fromOpsOrOverride, matchingDetail),
    [fromOpsOrOverride, matchingDetail],
  );
  const matchingRetained =
    retainedSession && retainedSession.id === sessionId ? retainedSession : null;
  // Keep the last observed view while `operations` drops a finished session (e.g. guests or
  // while `detail` is refetching) so Round 3 results never vanish mid-review.
  const session = useMemo(
    () => mergeSessionViews(matchingRetained, liveMerged),
    [matchingRetained, liveMerged],
  );

  // Store the latest merged snapshot during render (React's "previous renders" pattern).
  if (liveMerged && prevLiveMerged !== liveMerged) {
    setPrevLiveMerged(liveMerged);
    setRetainedSession(session ?? liveMerged);
  }

  const missingLiveFromOps = Boolean(
    !sessionIdProp &&
      !sessionOverride &&
      session &&
      LIVE_IN_PROGRESS_STATUSES.has(session.status) &&
      !fromOpsOrOverride &&
      operations != null,
  );

  useEffect(() => {
    if (!missingLiveFromOps || !session) return;
    if (isAuthenticated) {
      void queryClient.invalidateQueries({ queryKey: gameKeys.session(session.id) });
    }
    const timer = setTimeout(
      () => setMissingGraceTimedOutForId(session.id),
      MISSING_LIVE_TERMINAL_GRACE_MS,
    );
    return () => clearTimeout(timer);
  }, [missingLiveFromOps, session, isAuthenticated, queryClient]);

  const nowMs = useRerenderAt([
    session?.scheduledStartAt,
    session?.roundPausedUntil,
    session?.winnerWindowEndsAt,
    session?.noWinnerGraceEndsAt,
  ]);

  // Follow the operations pick, except away from a finished round still on screen (or an
  // in-progress round that just dropped out of `operations` awaiting terminal confirmation).
  // (State adjusted during render: React's "store info from previous renders" pattern.)
  if (!sessionIdProp && !sessionOverride && candidateId !== followedId) {
    const dismissed = session != null && dismissedSessionIds.has(session.id);
    const holding = shouldHoldFollowedSession({
      session,
      candidateId,
      dismissed,
      missingFromOps: !fromOpsOrOverride,
      missingGraceTimedOut: session != null && missingGraceTimedOutForId === session.id,
    });
    if (!holding) setFollowedId(candidateId);
  }

  const advance = useCallback((finishedSessionId: string) => {
    dismissFinishedSession(finishedSessionId);
    setRetainedSession((prev) => (prev?.id === finishedSessionId ? null : prev));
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
