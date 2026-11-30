"use client";

import { useEffect, useMemo, useRef } from "react";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { mergeRoundWinnerRows } from "../chain-round-results";
import { LIVE_WINNER_SCOPE, useWinnerResultsQuery } from "../games.queries";
import type { ChainRoundResult, GameSession, SessionWinnerResult } from "../games.types";
import type { LivePresentationPhase } from "../live-presentation-phase";

/** Re-ask for a finished round's winner rows while some are still missing (≈ pause length). */
const ROUND_WINNERS_RETRY_MS = [1_000, 2_000, 4_000, 6_000, 6_000] as const;

/** Auto-shown round winners close after this, or when the pause ends if sooner. */
const ROUND_WINNERS_AUTO_CLOSE_MS = 8_000;

function autoCloseAtFor(pausedUntil: string | null | undefined): string {
  const byTimer = Date.now() + ROUND_WINNERS_AUTO_CLOSE_MS;
  const byPause = pausedUntil ? new Date(pausedUntil).getTime() : NaN;
  return new Date(Number.isFinite(byPause) ? Math.min(byTimer, byPause) : byTimer).toISOString();
}

function planWinners(round: ChainRoundResult) {
  return {
    winners: (round.winners ?? []).map((w) => ({
      cartelaId: w.gameCartelaId ?? undefined,
      cartelaNumber: w.cartelaNumber,
      amount: w.amount,
    })),
  };
}

interface RoundWinnersInput {
  sessionId: string;
  session: GameSession;
  phase: LivePresentationPhase;
  currentRound: number;
  isChainGame: boolean;
  chainPlan: ChainRoundResult[] | undefined;
  lastFinishedChainRound: ChainRoundEvent | null;
  /** Show the finished round's winners once per pause (closes at `autoCloseAt`). */
  onAutoShow: (autoCloseAt: string) => void;
}

/**
 * Winner rows for the arena:
 * - during a chain inter-round pause, every winner of the round that just finished
 *   (named by the round plan, else that round's socket event), retried while rows are
 *   missing, and auto-shown once per pause (mobile `_maybeAutoShowChainInterRoundWinnerDialog`);
 * - in review, the session's winners reconciled against the final chain round.
 */
export function useRoundWinners({
  sessionId,
  session,
  phase,
  currentRound,
  isChainGame,
  chainPlan,
  lastFinishedChainRound,
  onAutoShow,
}: RoundWinnersInput) {
  const isInterRoundPause = phase === "interRoundPause";
  // During the pause the session already points at the next round.
  const finishedRound = Math.max(1, currentRound - 1);
  const resultsReady =
    session.status === "FINISHED" || session.status === "WINNER_WINDOW" || isInterRoundPause;
  // Pause rows live in their own cache entry: winner-window rows (fetched while only the
  // first claimer had won) must never stand in for the finished round's winners.
  const { data: fetchedResults, refetch: refetchResults } = useWinnerResultsQuery(
    sessionId,
    resultsReady && (isInterRoundPause || !session.winnerResults?.length),
    isInterRoundPause ? `round:${finishedRound}` : LIVE_WINNER_SCOPE,
  );
  const sessionWinnerResults = session.winnerResults;
  const rawWinnerResults = useMemo(
    () => (sessionWinnerResults?.length ? sessionWinnerResults : (fetchedResults ?? [])),
    [sessionWinnerResults, fetchedResults],
  );

  // A socket event from an earlier round (missed later events) must not name the winners.
  const finishedRoundEvent =
    lastFinishedChainRound && (lastFinishedChainRound.finishedRoundIndex ?? finishedRound) === finishedRound
      ? lastFinishedChainRound
      : null;
  const finishedRoundPlan = chainPlan?.find((r) => r.roundIndex === finishedRound && r.isDecided);
  const finishedRoundWinners = useMemo(
    () => (finishedRoundPlan?.winners?.length ? planWinners(finishedRoundPlan) : finishedRoundEvent),
    [finishedRoundPlan, finishedRoundEvent],
  );
  const interRound = useMemo(
    () =>
      isInterRoundPause
        ? mergeRoundWinnerRows(fetchedResults ?? [], finishedRoundWinners)
        : { results: [] as SessionWinnerResult[], missingNumbers: [] as number[] },
    [isInterRoundPause, fetchedResults, finishedRoundWinners],
  );

  // Rows still missing for named winners: the fetch raced the round's finalization.
  // Re-ask with a short backoff for the length of the pause.
  const missingWinnersKey = interRound.missingNumbers.join(",");
  useEffect(() => {
    if (!isInterRoundPause || !missingWinnersKey) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const retry = () => {
      void refetchResults();
      attempt += 1;
      if (attempt < ROUND_WINNERS_RETRY_MS.length) timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[attempt]);
    };
    timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[0]);
    return () => clearTimeout(timer);
  }, [isInterRoundPause, missingWinnersKey, refetchResults]);

  // Final chain round: same reconciliation against that round's winner list.
  const finalRoundPlan = useMemo(() => {
    if (!isChainGame || !chainPlan) return null;
    const decided = chainPlan.filter((r) => r.isDecided && r.winners?.length);
    return decided.length > 0 ? decided.reduce((a, b) => (b.roundIndex > a.roundIndex ? b : a)) : null;
  }, [isChainGame, chainPlan]);
  const winnerResults = useMemo(
    () =>
      phase === "review" && finalRoundPlan
        ? mergeRoundWinnerRows(rawWinnerResults, planWinners(finalRoundPlan)).results
        : rawWinnerResults,
    [phase, finalRoundPlan, rawWinnerResults],
  );

  const onAutoShowRef = useRef(onAutoShow);
  useEffect(() => {
    onAutoShowRef.current = onAutoShow;
  });
  const autoShownPauseRef = useRef<string | null>(null);
  const interRoundCount = interRound.results.length;
  useEffect(() => {
    if (!isInterRoundPause || interRoundCount === 0) return;
    const pauseKey = `${sessionId}:${finishedRound}`;
    if (autoShownPauseRef.current === pauseKey) return;
    autoShownPauseRef.current = pauseKey;
    onAutoShowRef.current(autoCloseAtFor(session.roundPausedUntil));
  }, [isInterRoundPause, interRoundCount, sessionId, finishedRound, session.roundPausedUntil]);

  return {
    isInterRoundPause,
    finishedRound,
    finishedRoundPlan,
    finishedRoundWinners,
    interRound,
    interRoundResults: interRound.results,
    winnerResults,
  };
}
