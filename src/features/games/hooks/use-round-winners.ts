"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cartelaKeys } from "@/features/cartelas/cartelas.queries";
import type { Cartela } from "@/features/cartelas/cartelas.types";
import type { ChainRoundEvent } from "@/lib/socket/socket-payloads";
import { chainPrizeSummary } from "../chain-prizes";
import {
  mergeFallbackWinnerRows,
  mergeRoundWinnerRows,
  resolveChainTerminalRoundIndex,
} from "../chain-round-results";
import {
  gameKeys,
  LIVE_WINNER_SCOPE,
  TERMINAL_WINNER_SCOPE,
  useBigGameSlotRoundWinnersQuery,
  useChainRoundWinnersQuery,
  useWinnerResultsQuery,
} from "../games.queries";
import type { ChainRoundResult, GameSession, SessionWinnerResult } from "../games.types";
import type { LivePresentationPhase } from "../live-presentation-phase";
import {
  collectExpectedWinnerNumbers,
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

type RoundWinnerRefEntry = {
  cartelaId?: string;
  cartelaNumber: number;
  amount?: string | number | null;
};

/** Combine winner lists for the same round across multiple sources without dropping co-winners. */
function unionRoundWinnerRefs(
  ...sources: Array<ReadonlyArray<RoundWinnerRefEntry> | null | undefined>
): { winners: RoundWinnerRefEntry[] } | null {
  const byKey = new Map<string, RoundWinnerRefEntry>();
  const keyOrder: string[] = [];
  for (const list of sources) {
    if (!list?.length) continue;
    for (const item of list) {
      if (!(item.cartelaNumber > 0) && !item.cartelaId) continue;
      const key = item.cartelaNumber > 0 ? `n:${item.cartelaNumber}` : `id:${item.cartelaId}`;
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, { ...item });
        keyOrder.push(key);
      } else {
        byKey.set(key, {
          cartelaId: prev.cartelaId ?? item.cartelaId,
          cartelaNumber: prev.cartelaNumber > 0 ? prev.cartelaNumber : item.cartelaNumber,
          amount: prev.amount ?? item.amount,
        });
      }
    }
  }
  return keyOrder.length > 0 ? { winners: keyOrder.map((k) => byKey.get(k)!) } : null;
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
  autoCloseAt: string | null;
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
  const queryClient = useQueryClient();
  const isInterRoundPause = phase === "interRoundPause";
  const isBigGame = Boolean(session.isBigGame);
  // During the pause the session already points at the next round.
  const finishedRound = Math.max(1, currentRound - 1);
  const resultsReady =
    session.status === "FINISHED" || session.status === "WINNER_WINDOW" || isInterRoundPause;

  const finalRoundIndex = isChainGame
    ? resolveChainTerminalRoundIndex({
        currentRound,
        roundCount: session.roundCount,
        status: session.status,
      })
    : 1;

  // Scope winner-results per round & lifecycle phase so Round 1/2 WINNER_WINDOW caches never bleed
  // into Round 3 or terminal review.
  const winnerScope = isInterRoundPause
    ? `round:${finishedRound}:pause`
    : phase === "review"
      ? TERMINAL_WINNER_SCOPE
      : `round:${currentRound}:ww`;

  const {
    data: fetchedResults,
    isLoading: winnerResultsLoading,
    isFetching: winnerResultsFetching,
    isError: winnerResultsFailed,
    refetch: refetchResults,
  } = useWinnerResultsQuery(sessionId, resultsReady, winnerScope);

  // Mirror Mobile: fetch chain `/round-winners` on inter-round pause or terminal review (not during play),
  // preventing stale [R1, R2] caches from blocking Round 3 on poll/reconnect transitions.
  const chainWinnersEnabled = Boolean(
    isChainGame &&
      sessionId &&
      (isInterRoundPause ||
        phase === "review" ||
        session.status === "FINISHED" ||
        session.status === "NO_WINNER"),
  );
  const chainWinnersScope = phase === "review" ? TERMINAL_WINNER_SCOPE : LIVE_WINNER_SCOPE;
  const {
    data: chainWinners,
    isLoading: chainWinnersLoading,
    isFetching: chainWinnersFetching,
    isError: chainWinnersFailed,
    refetch: refetchChainWinners,
  } = useChainRoundWinnersQuery(sessionId, chainWinnersEnabled, chainWinnersScope);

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
  // Combine authenticated HTTP results and public `game:finished` rows so a partial
  // or stale snapshot from one source never hides a co-winner present in the other.
  const rawWinnerResults = useMemo(
    () => enrichRows(mergeFallbackWinnerRows(fetchedResults ?? [], sessionWinnerResults ?? [])),
    [enrichRows, fetchedResults, sessionWinnerResults],
  );

  const enrichedChainWinners = useMemo(() => {
    if (!chainWinners) return chainWinners;
    return {
      ...chainWinners,
      rounds: chainWinners.rounds.map((round) => ({
        ...round,
        winnerResults: enrichRows(round.winnerResults),
      })),
    };
  }, [chainWinners, enrichRows]);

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
  const finishedChainWinnersRound = enrichedChainWinners?.rounds.find((r) => r.roundIndex === finishedRound);
  const finishedRoundSessionEntry = session.roundResults?.find(
    (r) => r.roundIndex === finishedRound && r.isDecided !== false,
  );
  const finishedRoundWinners = useMemo(
    () =>
      unionRoundWinnerRefs(
        finishedRoundPlan?.winners?.length ? planWinners(finishedRoundPlan).winners : null,
        finishedChainWinnersRound?.winnerResults.map((w) => ({
          cartelaId: w.gameCartelaId,
          cartelaNumber: w.cartelaNumber,
          amount: w.amount,
        })),
        finishedRoundEvent?.winners,
        finishedRoundSessionEntry ? planWinners(finishedRoundSessionEntry).winners : null,
      ),
    [finishedRoundPlan, finishedChainWinnersRound, finishedRoundEvent, finishedRoundSessionEntry],
  );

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
    // A winner list that matches no row (stale event / id drift) must not hide the server's
    // rows for the finished round — same fallback as `chainInterRoundResults` (mobile parity).
    const merged = mergeRoundWinnerRows(interRoundCombinedRows, finishedRoundWinners, interRoundPrize, {
      allowMismatchedFallback: true,
    });
    const modalResults = filterCompleteModalWinnerResults(merged.results);
    const expectedNums = collectExpectedWinnerNumbers({
      roundWinners: finishedRoundWinners?.winners,
      roundResults: session.roundResults,
      roundIndex: finishedRound,
    });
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
  }, [isInterRoundPause, interRoundCombinedRows, finishedRoundWinners, interRoundPrize, session.roundResults, finishedRound]);

  // Final chain round: match ONLY the terminal round itself — never fall back to Round 1/2,
  // which would overwrite Round 3 winners or suppress retries while Round 3 is still finalizing.
  const finalRoundPlan = useMemo(() => {
    if (!isChainGame || !chainPlan) return null;
    return (
      chainPlan.find(
        (r) => r.roundIndex === finalRoundIndex && r.isDecided && (r.winners?.length ?? 0) > 0,
      ) ?? null
    );
  }, [isChainGame, chainPlan, finalRoundIndex]);

  const finalChainWinnersRound = useMemo(() => {
    if (!isChainGame || !enrichedChainWinners?.rounds.length) return null;
    return (
      enrichedChainWinners.rounds.find(
        (r) => r.roundIndex === finalRoundIndex && r.winnerResults.length > 0,
      ) ?? null
    );
  }, [isChainGame, enrichedChainWinners, finalRoundIndex]);

  const finalSessionRoundEntry = useMemo(() => {
    if (!isChainGame || !session.roundResults?.length) return null;
    return (
      session.roundResults.find(
        (r) => r.roundIndex === finalRoundIndex && r.isDecided !== false && (r.winners?.length ?? 0) > 0,
      ) ?? null
    );
  }, [isChainGame, session.roundResults, finalRoundIndex]);

  const terminalRoundRef = useMemo(() => {
    const payoutRefs =
      phase === "review" && session.status === "FINISHED" && session.winnerPayouts?.length
        ? session.winnerPayouts.map((p) => ({
            cartelaId: p.cartelaId,
            cartelaNumber: p.cartelaNumber,
            amount: p.amount,
          }))
        : null;
    return unionRoundWinnerRefs(
      finalRoundPlan?.winners?.length ? planWinners(finalRoundPlan).winners : null,
      finalChainWinnersRound?.winnerResults.map((w) => ({
        cartelaId: w.gameCartelaId,
        cartelaNumber: w.cartelaNumber,
        amount: w.amount,
      })),
      finalSessionRoundEntry?.winners?.length ? planWinners(finalSessionRoundEntry).winners : null,
      payoutRefs,
    );
  }, [finalRoundPlan, finalChainWinnersRound, finalSessionRoundEntry, phase, session.status, session.winnerPayouts]);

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
    const expectedFromRef = collectExpectedWinnerNumbers({
      roundWinners: isChainGame ? terminalRoundRef?.winners : undefined,
      winnerPayouts: session.winnerPayouts,
      sessionWinnerResults: phase === "review" ? sessionWinnerResults : undefined,
      roundResults: isChainGame ? session.roundResults : undefined,
      roundIndex: isChainGame ? finalRoundIndex : undefined,
    });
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
  }, [
    phase,
    isChainGame,
    terminalCombinedRows,
    terminalRoundRef,
    terminalRoundPrize,
    rawWinnerResults,
    session.winnerPayouts,
    sessionWinnerResults,
    session.roundResults,
    finalRoundIndex,
  ]);
  const winnerResults = terminalMerged.results;
  const terminalModalResults = terminalMerged.modalResults;

  const refetchAllWinners = useCallback(() => {
    void refetchResults();
    if (isChainGame && chainWinnersEnabled) {
      void refetchChainWinners();
      void queryClient.invalidateQueries({ queryKey: gameKeys.chainRounds(sessionId) });
    }
    if (isBigGame && bigGameWinnersEnabled) void refetchBigGameWinners();
  }, [
    refetchResults,
    refetchChainWinners,
    refetchBigGameWinners,
    queryClient,
    sessionId,
    isChainGame,
    chainWinnersEnabled,
    isBigGame,
    bigGameWinnersEnabled,
  ]);

  // Invalidate cached chain & winner queries whenever pause or terminal review is reached via
  // any path (socket OR HTTP polling/resync), so earlier [R1, R2] caches never stick on Round 3.
  const lastInvalidatedBoundaryRef = useRef<string | null>(null);
  const boundaryInvalidationKey = isInterRoundPause
    ? `${sessionId}:pause:${finishedRound}`
    : phase === "review" && (session.status === "FINISHED" || session.status === "NO_WINNER")
      ? `${sessionId}:review:${session.status}:${finalRoundIndex}`
      : null;
  useEffect(() => {
    if (!boundaryInvalidationKey || lastInvalidatedBoundaryRef.current === boundaryInvalidationKey) {
      return;
    }
    lastInvalidatedBoundaryRef.current = boundaryInvalidationKey;
    void queryClient.invalidateQueries({ queryKey: gameKeys.winnerResults(sessionId) });
    void queryClient.invalidateQueries({ queryKey: cartelaKeys.myCartelas(sessionId) });
    if (isChainGame) {
      void queryClient.invalidateQueries({ queryKey: gameKeys.chainRounds(sessionId) });
      void queryClient.invalidateQueries({ queryKey: gameKeys.chainRoundWinners(sessionId) });
    }
  }, [boundaryInvalidationKey, isChainGame, queryClient, sessionId]);

  const terminalHistoryIncomplete = Boolean(
    isChainGame &&
      phase === "review" &&
      (session.status === "FINISHED" || session.status === "NO_WINNER") &&
      !chainWinnersFailed &&
      !chainWinners?.rounds.some((r) => r.roundIndex >= finalRoundIndex),
  );

  // Rows still missing for named winners, incomplete boards, or un-finalized Round N history.
  const activeMissingKey = isInterRoundPause
    ? interRound.missingNumbers.join(",")
    : phase === "winnerWindow" || phase === "review"
      ? [
          ...terminalMerged.missingNumbers.map(String),
          ...(terminalHistoryIncomplete ? [`history:${finalRoundIndex}`] : []),
        ].join(",")
      : "";
  useEffect(() => {
    if (!activeMissingKey) return;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const retry = () => {
      refetchAllWinners();
      attempt += 1;
      const keepPollingReviewHistory =
        attempt < 20 && terminalHistoryIncomplete && phase === "review";
      if (attempt < ROUND_WINNERS_RETRY_MS.length || keepPollingReviewHistory) {
        const delay =
          ROUND_WINNERS_RETRY_MS[
            Math.min(attempt, ROUND_WINNERS_RETRY_MS.length - 1)
          ];
        timer = setTimeout(retry, delay);
      }
    };
    timer = setTimeout(retry, ROUND_WINNERS_RETRY_MS[0]);
    return () => clearTimeout(timer);
  }, [activeMissingKey, refetchAllWinners, terminalHistoryIncomplete, phase]);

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
  // FINISHED is terminal: a cached `roundPausedUntil` from a missed `chain:round_started`
  // must not suppress the final popup (mobile gates on the final round's results only).
  const terminalWaitKey =
    phase === "review" && session.status === "FINISHED" && terminalModalResults.length > 0 ? sessionId : null;
  const terminalSettled = useSettleGrace(terminalWaitKey);
  const hasAuthoritativeFinalConfirmation =
    !isChainGame ||
    Boolean(finalRoundPlan || finalChainWinnersRound || sessionWinnerResults?.length || session.winnerPayouts?.length) ||
    Boolean(finalSessionRoundEntry);
  const chainFinalReady =
    !isChainGame ||
    (session.status === "FINISHED" &&
      terminalModalResults.length > 0 &&
      (hasAuthoritativeFinalConfirmation || terminalSettled));
  const terminalAutoShowReady =
    chainFinalReady &&
    isWinnerAutoShowReady({
      completeCount: terminalModalResults.length,
      missingCount: terminalMerged.missingNumbers.length,
      isFetching:
        winnerResultsFetching ||
        chainPlanFetching ||
        chainWinnersFetching ||
        (isChainGame && terminalHistoryIncomplete && !terminalRoundRef),
      hasSettled: terminalSettled,
    });
  useEffect(() => {
    if (!terminalWaitKey || !terminalAutoShowReady) return;
    if (autoShownTerminalRef.current === sessionId) return;
    autoShownTerminalRef.current = sessionId;
    onAutoShowRef.current({
      kind: "terminal",
      roundIndex: null,
      autoCloseAt: null,
    });
  }, [terminalWaitKey, terminalAutoShowReady, sessionId]);

  return {
    isInterRoundPause,
    finishedRound,
    finishedRoundPlan,
    finishedRoundWinners,
    finalRoundIndex,
    chainWinners: enrichedChainWinners,
    chainWinnersFetching,
    chainWinnersFailed,
    winnerResultsFailed,
    terminalHistoryIncomplete,
    bigGameWinners,
    bigGameWinnersLoading: bigGameWinnersLoading || bigGameWinnersFetching,
    bigGameWinnersFailed,
    interRound,
    interRoundResults: interRound.modalResults.length > 0 ? interRound.modalResults : interRound.results,
    winnerResults,
    terminalModalResults,
    terminalMissingNumbers: terminalMerged.missingNumbers,
    isLoadingResults: winnerResultsLoading || (isChainGame && (chainWinnersLoading || chainPlanLoading)),
    isFetchingResults: winnerResultsFetching || (isChainGame && (chainWinnersFetching || chainPlanFetching)),
    refetchWinners: refetchAllWinners,
  };
}
