"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { chainPrizeSummary } from "../chain-prizes";
import { mergeFallbackWinnerRows, mergeRoundWinnerRows } from "../chain-round-results";
import {
  LIVE_WINNER_SCOPE,
  useBigGameSlotRoundWinnersQuery,
  useChainRoundWinnersQuery,
  useWinnerResultsQuery,
} from "../games.queries";
import type { ChainRoundResult, GameSession, SessionWinnerResult } from "../games.types";
import type { LivePresentationPhase } from "../live-presentation-phase";
import {
  filterCompleteModalWinnerResults,
  isWinnerAutoShowReady,
  mergeSessionWinnerResultsForDisplay,
  resolveMissingWinnerNumbers,
} from "../winner-results-display";

/** Re-ask for a finished round's winner rows while some are still missing (≈ pause length). */
const ROUND_WINNERS_RETRY_MS = [500, 1_000, 1_500, 2_500, 4_000, 6_000] as const;

/** Hold auto-open briefly so co-winners & round refetches can finish before popping the modal. */
const AUTO_SHOW_SETTLE_GRACE_MS = 2_500;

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

/** Tracks whether an active wait key has hit its settle grace deadline (pure state-reset safe). */
function useSettleGrace(waitKey: string | null): boolean {
  const [settledKey, setSettledKey] = useState<string | null>(null);
  useEffect(() => {
    if (!waitKey) return;
    const timer = setTimeout(() => setSettledKey(waitKey), AUTO_SHOW_SETTLE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [waitKey]);
  return Boolean(waitKey && settledKey === waitKey);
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
  chainPlanFetching?: boolean;
  lastFinishedChainRound: ChainRoundEvent | null;
  myCartelas?: readonly Cartela[];
  lastCalledNumber?: { letter: string; number: number } | null;
  /** Show the finished round's winners once per pause or terminal finish. */
  onAutoShow: (payload: AutoShowWinnerPayload) => void;
}

/**
 * Winner rows for the arena (mirrored from Mobile `LiveReviewController`):
 * - enriches API results with `myCartelas` boards and `winnerPayouts`;
 * - filters incomplete rows out of modal auto-open (`filterCompleteModalWinnerResults`);
 * - gates terminal / inter-round auto-show on query `isFetching === false` and missing co-winners;
 * - retries missing co-winners quickly without pre-caching unsettled round-winners history.
 */
export function useRoundWinners({
  sessionId,
  session,
  phase,
  currentRound,
  isChainGame,
  chainPlan,
  chainPlanLoading = false,
  chainPlanFetching = false,
  lastFinishedChainRound,
  myCartelas = [],
  lastCalledNumber = null,
  onAutoShow,
}: RoundWinnersInput) {
  const isInterRoundPause = phase === "interRoundPause";
  const isBigGame = Boolean(session.isBigGame);
  // During the pause the session already points at the next round.
  const finishedRound = Math.max(1, currentRound - 1);
  const resultsReady =
    session.status === "FINISHED" || session.status === "WINNER_WINDOW" || isInterRoundPause;

  // Pause rows live in their own cache entry: winner-window rows (fetched while only the
  // first claimer had won) must never stand in for the finished round's winners.
  const {
    data: fetchedResults,
    isLoading: winnerResultsLoading,
    isFetching: winnerResultsFetching,
    refetch: refetchResults,
  } = useWinnerResultsQuery(
    sessionId,
    resultsReady,
    isInterRoundPause ? `round:${finishedRound}` : LIVE_WINNER_SCOPE,
  );

  // Only enable chain `/round-winners` once a round is pause-settled or review started
  // (or Round > 1 needs prior-round history), avoiding stale Round-1 cache during Round 1 WW.
  const chainWinnersEnabled = Boolean(
    isChainGame && sessionId && (isInterRoundPause || phase === "review" || currentRound > 1),
  );
  const {
    data: chainWinners,
    isLoading: chainWinnersLoading,
    isFetching: chainWinnersFetching,
    isError: chainWinnersFailed,
    refetch: refetchChainWinners,
  } = useChainRoundWinnersQuery(sessionId, chainWinnersEnabled);

  const bigGameWinnersEnabled = Boolean(isBigGame && session.slotId && phase === "review");
  const {
    data: bigGameWinners,
    isLoading: bigGameWinnersLoading,
    isFetching: bigGameWinnersFetching,
    isError: bigGameWinnersFailed,
    refetch: refetchBigGameWinners,
  } = useBigGameSlotRoundWinnersQuery(session.slotId ?? undefined, bigGameWinnersEnabled);

  const enrichRows = useCallback(
    (rows: readonly SessionWinnerResult[]) =>
      mergeSessionWinnerResultsForDisplay({
        apiResults: rows,
        myCartelas,
        winnerPayouts: session.winnerPayouts,
        lastCalledNumber,
      }),
    [myCartelas, session.winnerPayouts, lastCalledNumber],
  );

  const sessionWinnerResults = session.winnerResults;
  // Prefer authenticated HTTP results over public `game:finished` payload (which omits `owner`).
  const rawWinnerResults = useMemo(
    () => enrichRows(fetchedResults?.length ? fetchedResults : (sessionWinnerResults ?? [])),
    [enrichRows, fetchedResults, sessionWinnerResults],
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
        ? enrichRows(
            mergeFallbackWinnerRows(
              fetchedResults ?? [],
              finishedChainWinnersRound?.winnerResults ?? [],
            ),
          )
        : [],
    [isInterRoundPause, enrichRows, fetchedResults, finishedChainWinnersRound],
  );
  const interRoundPrize = prizes?.perRound[finishedRound - 1] ?? null;
  const interRound = useMemo(() => {
    if (!isInterRoundPause) {
      return {
        results: [] as SessionWinnerResult[],
        modalResults: [] as SessionWinnerResult[],
        missingNumbers: [] as number[],
      };
    }
    const merged = mergeRoundWinnerRows(interRoundCombinedRows, finishedRoundWinners, interRoundPrize);
    const modalResults = filterCompleteModalWinnerResults(merged.results);
    const expectedNums = (finishedRoundWinners?.winners ?? []).map((w) => w.cartelaNumber);
    const missingNumbers = Array.from(
      new Set([
        ...merged.missingNumbers,
        ...resolveMissingWinnerNumbers(modalResults, expectedNums),
      ]),
    );
    return {
      results: merged.results,
      modalResults,
      missingNumbers,
    };
  }, [isInterRoundPause, interRoundCombinedRows, finishedRoundWinners, interRoundPrize]);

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
        ? enrichRows(
            mergeFallbackWinnerRows(
              rawWinnerResults,
              finalChainWinnersRound?.winnerResults ?? [],
            ),
          )
        : rawWinnerResults,
    [phase, isChainGame, enrichRows, rawWinnerResults, finalChainWinnersRound],
  );
  const terminalRoundPrize = isChainGame
    ? (prizes?.perRound[finalRoundIndex - 1] ?? session.roundPrizeAmount ?? null)
    : null;
  const terminalMerged = useMemo(() => {
    const merged =
      phase === "review" && isChainGame
        ? mergeRoundWinnerRows(terminalCombinedRows, terminalRoundRef, terminalRoundPrize)
        : { results: rawWinnerResults, missingNumbers: [] as number[] };
    const modalResults = filterCompleteModalWinnerResults(merged.results);
    const expectedFromRef = isChainGame
      ? (terminalRoundRef?.winners ?? []).map((w) => w.cartelaNumber)
      : (session.winnerPayouts ?? []).map((p) => p.cartelaNumber);
    const missingNumbers = Array.from(
      new Set([
        ...merged.missingNumbers,
        ...resolveMissingWinnerNumbers(modalResults, expectedFromRef),
      ]),
    );
    return {
      results: merged.results,
      modalResults,
      missingNumbers,
    };
  }, [phase, isChainGame, terminalCombinedRows, terminalRoundRef, terminalRoundPrize, rawWinnerResults, session.winnerPayouts]);
  const winnerResults = terminalMerged.results;
  const terminalModalResults = terminalMerged.modalResults;

  const refetchAllWinners = useCallback(() => {
    void refetchResults();
    if (isChainGame && chainWinnersEnabled) void refetchChainWinners();
    if (isBigGame && bigGameWinnersEnabled) void refetchBigGameWinners();
  }, [refetchResults, refetchChainWinners, refetchBigGameWinners, isChainGame, chainWinnersEnabled, isBigGame, bigGameWinnersEnabled]);

  // Rows still missing for named winners or incomplete boards: re-ask quickly with backoff.
  const activeMissingKey = isInterRoundPause
    ? interRound.missingNumbers.join(",")
    : phase === "winnerWindow" || phase === "review"
      ? terminalMerged.missingNumbers.join(",")
      : "";
  useEffect(() => {
    if (!activeMissingKey) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const retry = () => {
      refetchAllWinners();
      attempt += 1;
      if (attempt < ROUND_WINNERS_RETRY_MS.length) {
        timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[attempt]);
      }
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
  const pauseKey = isInterRoundPause && interRound.modalResults.length > 0 ? `${sessionId}:${finishedRound}` : null;
  const pauseSettled = useSettleGrace(pauseKey);
  const interRoundAutoShowReady = isWinnerAutoShowReady({
    completeCount: interRound.modalResults.length,
    missingCount: interRound.missingNumbers.length,
    isFetching: winnerResultsFetching || chainPlanFetching || chainWinnersFetching,
    hasSettled: pauseSettled,
  });
  useEffect(() => {
    if (!pauseKey || !interRoundAutoShowReady) return;
    if (autoShownPauseRef.current === pauseKey) return;
    autoShownPauseRef.current = pauseKey;
    onAutoShowRef.current({
      kind: "interRound",
      roundIndex: finishedRound,
      autoCloseAt: autoCloseAtFor(session.roundPausedUntil),
    });
  }, [pauseKey, interRoundAutoShowReady, finishedRound, session.roundPausedUntil]);

  // 2. Terminal review auto-show (Round N of a chain game, or single-round FINISHED).
  const autoShownTerminalRef = useRef<string | null>(null);
  const chainFinalReady =
    !isChainGame ||
    ((Boolean(finalChainWinnersRound && finalChainWinnersRound.roundIndex >= currentRound) ||
      Boolean(finalRoundPlan && finalRoundPlan.roundIndex >= currentRound)) &&
      !chainPlanFetching &&
      !chainWinnersFetching);
  const terminalWaitKey =
    phase === "review" && session.status === "FINISHED" && terminalModalResults.length > 0 ? sessionId : null;
  const terminalSettled = useSettleGrace(terminalWaitKey);
  const terminalAutoShowReady =
    chainFinalReady &&
    isWinnerAutoShowReady({
      completeCount: terminalModalResults.length,
      missingCount: terminalMerged.missingNumbers.length,
      isFetching: winnerResultsFetching || chainPlanFetching || chainWinnersFetching,
      hasSettled: terminalSettled,
    });
  useEffect(() => {
    if (!terminalWaitKey || !terminalAutoShowReady) return;
    if (autoShownTerminalRef.current === sessionId) return;
    autoShownTerminalRef.current = sessionId;
    onAutoShowRef.current({
      kind: "terminal",
      roundIndex: isChainGame ? finalRoundIndex : null,
      autoCloseAt: new Date(Date.now() + ROUND_WINNERS_AUTO_CLOSE_MS).toISOString(),
    });
  }, [terminalWaitKey, terminalAutoShowReady, sessionId, isChainGame, finalRoundIndex]);

  return {
    isInterRoundPause,
    finishedRound,
    finishedRoundPlan,
    finishedRoundWinners,
    finalRoundIndex,
    chainWinners,
    chainWinnersFailed,
    bigGameWinners,
    bigGameWinnersLoading: bigGameWinnersLoading || bigGameWinnersFetching,
    bigGameWinnersFailed,
    interRound,
    interRoundResults: interRound.modalResults.length > 0 ? interRound.modalResults : interRound.results,
    winnerResults,
    terminalModalResults,
    terminalMissingNumbers: terminalMerged.missingNumbers,
    isLoadingResults: winnerResultsLoading || (isChainGame && (chainWinnersLoading || chainPlanLoading)),
    isFetchingResults: winnerResultsFetching || (isChainGame && chainWinnersFetching),
    refetchWinners: refetchAllWinners,
  };
}
