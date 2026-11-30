"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { chainPrizeSummary } from "../chain-prizes";
import { mergeFallbackWinnerRows, mergeRoundWinnerRows } from "../chain-round-results";
import {
  LIVE_WINNER_SCOPE,
  useChainRoundWinnersQuery,
  useWinnerResultsQuery,
} from "../games.queries";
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

export interface AutoShowWinnerPayload {
  kind: "interRound" | "terminal";
  roundIndex: number | null;
  autoCloseAt: string;
}

interface RoundWinnersInput {
  sessionId: string;
  session: GameSession;
  phase: LivePresentationPhase;
  currentRound: number;
  isChainGame: boolean;
  chainPlan: ChainRoundResult[] | undefined;
  chainPlanLoading?: boolean;
  lastFinishedChainRound: ChainRoundEvent | null;
  /** Show the finished round's winners once per pause or terminal finish. */
  onAutoShow: (payload: AutoShowWinnerPayload) => void;
}

/**
 * Winner rows for the arena:
 * - during a chain inter-round pause, every winner of the round that just finished
 *   (named by the round plan, `round-winners`, or socket event), retried while rows are
 *   missing, and auto-shown once per pause (mobile `_maybeAutoShowChainInterRoundWinnerDialog`);
 * - in review (`FINISHED`), the session's winners reconciled against the final chain round
 *   (and `/round-winners` + per-round prize split), auto-shown once per finished session
 *   (mobile `_maybeAutoShowWinnerCartelaDialog`).
 */
export function useRoundWinners({
  sessionId,
  session,
  phase,
  currentRound,
  isChainGame,
  chainPlan,
  chainPlanLoading = false,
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
  const {
    data: fetchedResults,
    isLoading: winnerResultsLoading,
    refetch: refetchResults,
  } = useWinnerResultsQuery(
    sessionId,
    resultsReady,
    isInterRoundPause ? `round:${finishedRound}` : LIVE_WINNER_SCOPE,
  );
  const {
    data: chainWinners,
    isLoading: chainWinnersLoading,
    refetch: refetchChainWinners,
  } = useChainRoundWinnersQuery(sessionId, Boolean(isChainGame && sessionId && resultsReady));

  const sessionWinnerResults = session.winnerResults;
  // Prefer authenticated HTTP results over public `game:finished` payload (which omits `owner`).
  const rawWinnerResults = useMemo(
    () => (fetchedResults?.length ? fetchedResults : (sessionWinnerResults ?? [])),
    [fetchedResults, sessionWinnerResults],
  );

  const prizes = useMemo(
    () => (isChainGame ? chainPrizeSummary(session, chainPlan) : null),
    [isChainGame, session, chainPlan],
  );

  // A socket event from an earlier round (missed later events) must not name the winners.
  const finishedRoundEvent =
    lastFinishedChainRound && (lastFinishedChainRound.finishedRoundIndex ?? finishedRound) === finishedRound
      ? lastFinishedChainRound
      : null;
  const finishedRoundPlan = chainPlan?.find((r) => r.roundIndex === finishedRound && r.isDecided);
  const finishedChainWinnersRound = chainWinners?.rounds.find((r) => r.roundIndex === finishedRound);
  const finishedRoundWinners = useMemo(() => {
    if (finishedRoundPlan?.winners?.length) return planWinners(finishedRoundPlan);
    if (finishedChainWinnersRound?.winnerResults.length) {
      return {
        winners: finishedChainWinnersRound.winnerResults.map((w) => ({
          cartelaId: w.gameCartelaId,
          cartelaNumber: w.cartelaNumber,
          amount: w.amount,
        })),
      };
    }
    return finishedRoundEvent;
  }, [finishedRoundPlan, finishedChainWinnersRound, finishedRoundEvent]);

  const interRoundCombinedRows = useMemo(
    () =>
      isInterRoundPause
        ? mergeFallbackWinnerRows(
            fetchedResults ?? [],
            finishedChainWinnersRound?.winnerResults ?? [],
          )
        : [],
    [isInterRoundPause, fetchedResults, finishedChainWinnersRound],
  );
  const interRoundPrize = prizes?.perRound[finishedRound - 1] ?? null;
  const interRound = useMemo(
    () =>
      isInterRoundPause
        ? mergeRoundWinnerRows(interRoundCombinedRows, finishedRoundWinners, interRoundPrize)
        : { results: [] as SessionWinnerResult[], missingNumbers: [] as number[] },
    [isInterRoundPause, interRoundCombinedRows, finishedRoundWinners, interRoundPrize],
  );

  // Final chain round: reconcile against `chainPlan` and `chainWinners` for the terminal round.
  const finalRoundPlan = useMemo(() => {
    if (!isChainGame || !chainPlan) return null;
    const exact = chainPlan.find((r) => r.roundIndex === currentRound && r.isDecided && r.winners?.length);
    if (exact) return exact;
    const decided = chainPlan.filter((r) => r.isDecided && r.winners?.length);
    return decided.length > 0 ? decided.reduce((a, b) => (b.roundIndex > a.roundIndex ? b : a)) : null;
  }, [isChainGame, chainPlan, currentRound]);

  const finalChainWinnersRound = useMemo(() => {
    if (!isChainGame || !chainWinners?.rounds.length) return null;
    const exact = chainWinners.rounds.find(
      (r) => r.roundIndex === currentRound && r.winnerResults.length > 0,
    );
    if (exact) return exact;
    const withWinners = chainWinners.rounds.filter((r) => r.winnerResults.length > 0);
    return withWinners.length > 0
      ? withWinners.reduce((a, b) => (b.roundIndex > a.roundIndex ? b : a))
      : null;
  }, [isChainGame, chainWinners, currentRound]);

  const finalRoundIndex = isChainGame
    ? Math.max(
        currentRound,
        finalRoundPlan?.roundIndex ?? 0,
        finalChainWinnersRound?.roundIndex ?? 0,
      )
    : 1;

  const terminalRoundRef = useMemo(() => {
    if (finalRoundPlan?.winners?.length) return planWinners(finalRoundPlan);
    if (finalChainWinnersRound?.winnerResults.length) {
      return {
        winners: finalChainWinnersRound.winnerResults.map((w) => ({
          cartelaId: w.gameCartelaId,
          cartelaNumber: w.cartelaNumber,
          amount: w.amount,
        })),
      };
    }
    return null;
  }, [finalRoundPlan, finalChainWinnersRound]);

  const terminalCombinedRows = useMemo(
    () =>
      phase === "review" && isChainGame
        ? mergeFallbackWinnerRows(
            rawWinnerResults,
            finalChainWinnersRound?.winnerResults ?? [],
          )
        : rawWinnerResults,
    [phase, isChainGame, rawWinnerResults, finalChainWinnersRound],
  );
  const terminalRoundPrize = isChainGame
    ? (prizes?.perRound[finalRoundIndex - 1] ?? session.roundPrizeAmount ?? null)
    : null;
  const terminalMerged = useMemo(
    () =>
      phase === "review" && isChainGame
        ? mergeRoundWinnerRows(terminalCombinedRows, terminalRoundRef, terminalRoundPrize)
        : { results: rawWinnerResults, missingNumbers: [] as number[] },
    [phase, isChainGame, terminalCombinedRows, terminalRoundRef, terminalRoundPrize, rawWinnerResults],
  );
  const winnerResults = terminalMerged.results;

  const refetchAllWinners = useCallback(() => {
    void refetchResults();
    if (isChainGame) void refetchChainWinners();
  }, [refetchResults, refetchChainWinners, isChainGame]);

  // Rows still missing for named winners: the fetch raced the round's finalization.
  // Re-ask with a short backoff for the length of the pause / review.
  const activeMissingKey = isInterRoundPause
    ? interRound.missingNumbers.join(",")
    : phase === "review"
      ? terminalMerged.missingNumbers.join(",")
      : "";
  useEffect(() => {
    if (!activeMissingKey) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const retry = () => {
      refetchAllWinners();
      attempt += 1;
      if (attempt < ROUND_WINNERS_RETRY_MS.length) timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[attempt]);
    };
    timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[0]);
    return () => clearTimeout(timer);
  }, [activeMissingKey, refetchAllWinners]);

  const onAutoShowRef = useRef(onAutoShow);
  useEffect(() => {
    onAutoShowRef.current = onAutoShow;
  });

  // 1. Inter-round pause auto-show (Rounds 1 .. N-1).
  const autoShownPauseRef = useRef<string | null>(null);
  const interRoundCount = interRound.results.length;
  useEffect(() => {
    if (!isInterRoundPause || interRoundCount === 0) return;
    const pauseKey = `${sessionId}:${finishedRound}`;
    if (autoShownPauseRef.current === pauseKey) return;
    autoShownPauseRef.current = pauseKey;
    onAutoShowRef.current({
      kind: "interRound",
      roundIndex: finishedRound,
      autoCloseAt: autoCloseAtFor(session.roundPausedUntil),
    });
  }, [isInterRoundPause, interRoundCount, sessionId, finishedRound, session.roundPausedUntil]);

  // 2. Terminal review auto-show (Round N of a chain game, or single-round FINISHED).
  const autoShownTerminalRef = useRef<string | null>(null);
  const chainFinalReady =
    !isChainGame ||
    Boolean(finalChainWinnersRound && finalChainWinnersRound.roundIndex >= currentRound) ||
    Boolean(finalRoundPlan && finalRoundPlan.roundIndex >= currentRound) ||
    (!chainPlanLoading && !chainWinnersLoading);
  const winnerCount = winnerResults.length;
  useEffect(() => {
    if (phase !== "review" || session.status !== "FINISHED" || winnerCount === 0 || !chainFinalReady) {
      return;
    }
    if (autoShownTerminalRef.current === sessionId) return;
    autoShownTerminalRef.current = sessionId;
    onAutoShowRef.current({
      kind: "terminal",
      roundIndex: isChainGame ? finalRoundIndex : null,
      autoCloseAt: new Date(Date.now() + ROUND_WINNERS_AUTO_CLOSE_MS).toISOString(),
    });
  }, [phase, session.status, winnerCount, chainFinalReady, sessionId, isChainGame, finalRoundIndex]);

  return {
    isInterRoundPause,
    finishedRound,
    finishedRoundPlan,
    finishedRoundWinners,
    finalRoundIndex,
    chainWinners,
    interRound,
    interRoundResults: interRound.results,
    winnerResults,
    terminalMissingNumbers: terminalMerged.missingNumbers,
    isLoadingResults: winnerResultsLoading || (isChainGame && chainWinnersLoading),
    refetchWinners: refetchAllWinners,
  };
}
