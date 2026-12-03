"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Award, Eye, RefreshCw, Timer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Spinner } from "@/components/ui/spinner";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import {
  LIVE_WINNER_SCOPE,
  TERMINAL_WINNER_SCOPE,
  useBigGameSlotRoundWinnersQuery,
  useChainRoundsQuery,
  useChainRoundWinnersQuery,
} from "../games.queries";
import type { ChainRoundResult, SessionWinnerResult } from "../games.types";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import type { WinnerPatternContext } from "../winner-pattern-cells";
import { buildAllRoundsWinnerGroups, type AllRoundsWinnerGroup } from "../winner-results-display";
import { WinnerBoardsPager } from "./winner-boards-pager";

interface WinnerDialogProps {
  results: SessionWinnerResult[];
  sessionId?: string;
  slotId?: string | null;
  isChainGame?: boolean;
  isBigGame?: boolean;
  /** True during terminal game review so chain winner history stays isolated from live round caches. */
  isTerminal?: boolean;
  /** Open straight on one round's winning card(s) (chain / big game). */
  initialRound?: number | null;
  /** Focus directly on this cartela number inside the pager when opening. */
  initialCartelaNumber?: number | null;
  /** Overrides the sheet title (e.g. "Round 2 winners"). */
  title?: string;
  /** Overrides the sheet subtitle (e.g. "Round 2 of 3"). */
  subtitle?: string;
  /** Round winners whose board row hasn't arrived yet. */
  pendingNumbers?: readonly number[];
  /** True while the caller is still fetching round winner rows. */
  isLoadingResults?: boolean;
  /** Triggered to refetch missing/pending winner rows. */
  onRetryResults?: () => void;
  /** Close automatically at this time (auto-shown round winners). */
  autoCloseAt?: string | null;
  /** Notify parent on interaction so any auto-close timer pauses/cancels. */
  onUserInteract?: () => void;
  /** Rule of `results`' round: used to rebuild the pattern if the server sent none. */
  ruleKey?: string | null;
  /** Session called balls: the pattern fallback uses those up to the winning ball. */
  calledBalls?: WinnerPatternContext["calledBalls"];
  /** Session-level chain round results fallback when plan/history lag. */
  sessionRoundResults?: readonly ChainRoundResult[];
  /** Active round index (e.g. Round 3) so `All Rounds` preserves it immediately. */
  activeRoundIndex?: number | null;
  /** Session total rounds count for display consistency. */
  roundCount?: number;
  onClose: () => void;
}

function RoundTitle({ round }: { round: AllRoundsWinnerGroup }) {
  const t = useTranslations("arena");
  const locale = useLocale();
  return (
    <span className="min-w-0 truncate">
      {t("roundNumber", { round: round.roundIndex })}
      {round.gameRuleKey && (
        <span className="ml-1 font-bold text-muted-foreground">
          · {getLocalizedRuleName(round.gameRuleKey, locale, round.gameRuleName)}
        </span>
      )}
    </span>
  );
}

/**
 * Bottom-sheet winning boards viewer matching Mobile `WinnerCartelaDialog`:
 * - "Round winners" shows the active round's winner(s);
 * - "All Rounds" lists every decided Chain / Big Game round strictly isolated per round;
 * - cancels auto-close immediately on user interaction;
 * - renders `BottomSheet` while mounted so loading/error states stay visible.
 */
function sliceBallsThroughWinningNumber(
  calledBalls: WinnerPatternContext["calledBalls"],
  winningNumber: number | null | undefined,
): WinnerPatternContext["calledBalls"] {
  if (!calledBalls?.length || winningNumber == null) return calledBalls;
  const ordered = [...calledBalls].sort((a, b) => a.order - b.order);
  const idx = ordered.findIndex((b) => b.number === winningNumber);
  return idx >= 0 ? ordered.slice(0, idx + 1) : ordered;
}

export function WinnerDialog({
  results,
  sessionId,
  slotId,
  isChainGame = false,
  isBigGame = false,
  isTerminal = false,
  initialRound = null,
  initialCartelaNumber = null,
  title,
  subtitle,
  pendingNumbers = [],
  isLoadingResults = false,
  onRetryResults,
  autoCloseAt = null,
  onUserInteract,
  ruleKey = null,
  calledBalls = null,
  sessionRoundResults = undefined,
  activeRoundIndex = null,
  roundCount = undefined,
  onClose,
}: WinnerDialogProps) {
  const t = useTranslations("arena");
  const tCommon = useTranslations();
  const [interacted, setInteracted] = useState(false);
  const [autoCloseSecondsLeft, setAutoCloseSecondsLeft] = useState<number | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const effectiveAutoCloseAt = interacted ? null : autoCloseAt;

  // Auto-close timer + header countdown badge, immediately stopped upon user interaction.
  useEffect(() => {
    if (!effectiveAutoCloseAt) {
      return;
    }
    const deadlineMs = new Date(effectiveAutoCloseAt).getTime();
    if (!Number.isFinite(deadlineMs)) {
      return;
    }
    const tick = () => {
      const remainingMs = deadlineMs - Date.now();
      if (remainingMs <= 0) {
        setAutoCloseSecondsLeft(0);
        onCloseRef.current();
        return false;
      }
      setAutoCloseSecondsLeft(Math.ceil(remainingMs / 1000));
      return true;
    };
    if (!tick()) return;
    const interval = setInterval(() => {
      if (!tick()) clearInterval(interval);
    }, 250);
    return () => clearInterval(interval);
  }, [effectiveAutoCloseAt]);

  const markInteracted = useCallback(() => {
    setInteracted(true);
    setAutoCloseSecondsLeft(null);
    onUserInteract?.();
  }, [onUserInteract]);

  const defaultTabFor = (round: number | null): "round" | "allRounds" =>
    round != null || (results.length === 0 && (isChainGame || isBigGame)) ? "allRounds" : "round";

  const [tab, setTab] = useState<"round" | "allRounds">(() => defaultTabFor(initialRound));
  const [viewRound, setViewRound] = useState<number | null>(initialRound);
  const [focusedCartelaNumber, setFocusedCartelaNumber] = useState<number | null>(initialCartelaNumber);
  const [prevInitialCartela, setPrevInitialCartela] = useState<number | null>(initialCartelaNumber);
  const [prevInitialRound, setPrevInitialRound] = useState<number | null>(initialRound);

  if (prevInitialCartela !== initialCartelaNumber) {
    setPrevInitialCartela(initialCartelaNumber);
    setFocusedCartelaNumber(initialCartelaNumber);
  }
  if (prevInitialRound !== initialRound) {
    setPrevInitialRound(initialRound);
    setViewRound(initialRound);
    setTab(defaultTabFor(initialRound));
  }

  const {
    data: chainWinners,
    isLoading: chainWinnersLoading,
    isError: chainWinnersError,
    refetch: refetchChainWinners,
  } = useChainRoundWinnersQuery(
    sessionId,
    Boolean(isChainGame && sessionId),
    isTerminal ? TERMINAL_WINNER_SCOPE : LIVE_WINNER_SCOPE,
  );
  const {
    data: bigGameWinners,
    isLoading: bigGameWinnersLoading,
    isError: bigGameWinnersError,
    refetch: refetchBigGameWinners,
  } = useBigGameSlotRoundWinnersQuery(slotId ?? undefined, Boolean(isBigGame && slotId));
  // `round-winners` may omit a round's rule name/key; chain plan fills it in cleanly.
  const { data: chainPlan, refetch: refetchChainPlan } = useChainRoundsQuery(
    sessionId,
    Boolean(isChainGame && sessionId),
  );

  // When opening straight to a round, ensure that round's history is fetched if absent.
  useEffect(() => {
    if (viewRound == null) return;
    if (isChainGame && sessionId && !chainWinners?.rounds.some((r) => r.roundIndex === viewRound)) {
      void refetchChainWinners();
    } else if (isBigGame && slotId && !bigGameWinners?.rounds.some((r) => r.roundIndex === viewRound)) {
      void refetchBigGameWinners();
    }
  }, [viewRound, isChainGame, isBigGame, sessionId, slotId, chainWinners, bigGameWinners, refetchChainWinners, refetchBigGameWinners]);

  const allRounds = useMemo(
    () =>
      buildAllRoundsWinnerGroups({
        isChainGame,
        isBigGame,
        chainRounds: chainWinners,
        chainPlan,
        bigGameRounds: bigGameWinners,
        sessionRoundResults,
        activeResults: activeRoundIndex != null ? results : [],
        activeRoundIndex,
        activePendingNumbers: activeRoundIndex != null ? pendingNumbers : [],
        roundCount,
      }),
    [
      isChainGame,
      isBigGame,
      chainWinners,
      chainPlan,
      bigGameWinners,
      sessionRoundResults,
      results,
      activeRoundIndex,
      pendingNumbers,
      roundCount,
    ],
  );

  const hasAllRounds = allRounds.length > 0;
  const selectedRound = viewRound != null ? allRounds.find((r) => r.roundIndex === viewRound) : undefined;
  const allRoundsLoading =
    (isChainGame && chainWinnersLoading) || (isBigGame && bigGameWinnersLoading);
  const allRoundsError =
    (isChainGame && chainWinnersError) || (isBigGame && bigGameWinnersError);

  // Strictly isolated per round: never borrow caller `results` when viewing another round.
  const activeResultsForRound = selectedRound ? selectedRound.winnerResults : [];
  const iWon =
    viewRound != null
      ? Boolean(selectedRound?.winnerResults.some((r) => r.isMine))
      : results.some((r) => r.isMine);
  const showTabs = (hasAllRounds || isChainGame || isBigGame) && results.length > 0;
  const showAllRounds =
    viewRound != null ||
    ((isChainGame || isBigGame) && (tab === "allRounds" || results.length === 0));

  const retryAll = () => {
    markInteracted();
    onRetryResults?.();
    if (isChainGame) {
      void refetchChainWinners();
      void refetchChainPlan();
    }
    if (isBigGame) void refetchBigGameWinners();
  };

  const countdownChip =
    effectiveAutoCloseAt && autoCloseSecondsLeft != null && autoCloseSecondsLeft > 0 ? (
      <span
        aria-label={t("closesIn", { time: `${autoCloseSecondsLeft}s` })}
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black tabular-nums text-amber-700 dark:text-[#F5C542]"
      >
        <Timer className="h-3 w-3" />
        {autoCloseSecondsLeft}s
      </span>
    ) : null;

  return (
    <BottomSheet
      open
      onClose={onClose}
      headerRight={countdownChip}
      title={
        title ??
        (selectedRound
          ? t("roundWinnersTitle", { round: selectedRound.roundIndex })
          : iWon
            ? t("youWon")
            : t("roundWinners"))
      }
      subtitle={
        subtitle ??
        (!showAllRounds && results.length > 1 ? t("splitWin", { count: results.length }) : undefined)
      }
    >
      <div className="space-y-3">
        {showTabs && (
          <div className="flex rounded-xl border border-border bg-surface-raised p-1">
            <button
              type="button"
              onClick={() => {
                markInteracted();
                setViewRound(null);
                setTab("round");
                // Clear cartela focus carried over from another round.
                if (
                  focusedCartelaNumber != null &&
                  !results.some((r) => r.cartelaNumber === focusedCartelaNumber) &&
                  !pendingNumbers.includes(focusedCartelaNumber)
                ) {
                  setFocusedCartelaNumber(null);
                }
              }}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "round" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {t("roundWinners")}
            </button>
            <button
              type="button"
              onClick={() => {
                markInteracted();
                setTab("allRounds");
                setViewRound(null);
                setFocusedCartelaNumber(null);
              }}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "allRounds" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {hasAllRounds ? t("allRoundsCount", { count: allRounds.length }) : t("roundsLabel")}
            </button>
          </div>
        )}

        {showAllRounds ? (
          viewRound != null ? (
            <div className="space-y-2.5">
              {hasAllRounds && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    markInteracted();
                    setViewRound(null);
                    setFocusedCartelaNumber(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-black text-muted-foreground active:scale-95"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {t("allRoundsCount", { count: allRounds.length })}
                </button>
              )}

              {selectedRound ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-xs font-black">
                    <RoundTitle round={selectedRound} />
                    <span className="shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]">
                      {formatEtb(selectedRound.prizeAmount)}
                    </span>
                  </div>
                  <WinnerBoardsPager
                    key={`${selectedRound.roundIndex}-${focusedCartelaNumber ?? "first"}`}
                    results={activeResultsForRound}
                    pendingNumbers={selectedRound.pendingNumbers}
                    initialCartelaNumber={focusedCartelaNumber}
                    isLoading={allRoundsLoading || isLoadingResults}
                    onPendingChipTap={retryAll}
                    onUserInteract={markInteracted}
                    context={{
                      ruleKey: selectedRound.gameRuleKey ?? ruleKey,
                      calledBalls: sliceBallsThroughWinningNumber(
                        calledBalls,
                        selectedRound.winningBallNumber ??
                          activeResultsForRound.find((r) => r.lastCalledNumber?.number != null)?.lastCalledNumber
                            ?.number,
                      ),
                      winningBallNumber:
                        selectedRound.winningBallNumber ??
                        activeResultsForRound.find((r) => r.lastCalledNumber?.number != null)?.lastCalledNumber
                          ?.number ??
                        null,
                    }}
                  />
                </>
              ) : allRoundsLoading || isLoadingResults ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Spinner className="size-6" />
                  <span>{t("loadingWinner")}</span>
                </div>
              ) : allRoundsError ? (
                <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center">
                  <p className="text-xs font-semibold text-muted-foreground">{t("winnerResultsLoadFailed")}</p>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.selection();
                      retryAll();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C542] px-3 py-1.5 text-xs font-black text-[#2B0A57] active:scale-95"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {tCommon("retry")}
                  </button>
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">{t("noWinnerTitle")}</p>
              )}
            </div>
          ) : allRoundsLoading && !hasAllRounds ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Spinner className="size-6" />
              <span>{t("loadingWinner")}</span>
            </div>
          ) : allRoundsError && !hasAllRounds ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-6 text-center">
              <p className="text-xs font-semibold text-muted-foreground">{t("winnerResultsLoadFailed")}</p>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  retryAll();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5C542] px-3 py-1.5 text-xs font-black text-[#2B0A57] active:scale-95"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t("retry")}
              </button>
            </div>
          ) : !hasAllRounds ? (
            <p className="py-6 text-center text-xs text-muted-foreground">{t("noWinnerTitle")}</p>
          ) : (
            <div className="space-y-2">
              {allRounds.map((round) => {
                const hasWinners =
                  round.winnerResults.length > 0 || round.pendingNumbers.length > 0;
                return (
                  <div
                    key={round.roundIndex}
                    className="space-y-1.5 rounded-2xl border border-border bg-surface-raised p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-black">
                      <RoundTitle round={round} />
                      <span
                        className={cn(
                          "shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]",
                          round.isForfeited && "line-through opacity-70",
                        )}
                      >
                        {formatEtb(round.prizeAmount)}
                      </span>
                    </div>
                    {round.isForfeited ? (
                      <p className="text-[11px] text-muted-foreground line-through">
                        {t("chainRoundState.FORFEITED")}
                      </p>
                    ) : !hasWinners ? (
                      <p className="text-[11px] text-muted-foreground">{t("noWinnerTitle")}</p>
                    ) : (
                      <div className="flex items-stretch gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          {round.winnerResults.map((w) => (
                            <button
                              key={w.gameCartelaId}
                              type="button"
                              onClick={() => {
                                haptics.selection();
                                markInteracted();
                                setFocusedCartelaNumber(w.cartelaNumber);
                                setViewRound(round.roundIndex);
                              }}
                              className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1 text-left text-[11px] transition hover:border-amber-500/60 active:scale-[0.99]"
                            >
                              <span className="flex min-w-0 items-center gap-1 truncate font-bold tabular-nums">
                                <Award className="h-3 w-3 shrink-0 text-amber-500" />#{w.cartelaNumber}
                                {w.isMine ? ` (${t("yours")})` : w.phoneNumber ? ` · ${w.phoneNumber}` : ""}
                              </span>
                              <span className="shrink-0 font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                                {formatEtb(w.amount)}
                              </span>
                            </button>
                          ))}
                          {round.pendingNumbers.map((n) => (
                            <button
                              key={`pending-${n}`}
                              type="button"
                              onClick={() => {
                                haptics.selection();
                                markInteracted();
                                setFocusedCartelaNumber(n);
                                setViewRound(round.roundIndex);
                                retryAll();
                              }}
                              className="flex w-full items-center justify-between rounded-xl border border-dashed border-amber-500/50 bg-card px-2.5 py-1 text-left text-[11px] font-bold tabular-nums active:scale-[0.99]"
                            >
                              <span className="flex items-center gap-1">
                                <Award className="h-3 w-3 shrink-0 text-amber-500" />#{n}
                              </span>
                              <span className="text-[10px] text-muted-foreground">{t("view")}</span>
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            haptics.selection();
                            markInteracted();
                            setFocusedCartelaNumber(null);
                            setViewRound(round.roundIndex);
                          }}
                          aria-label={t("viewWinningCard")}
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#F5C542] px-3 text-[11px] font-black text-[#2B0A57] active:scale-95"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t("view")}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <WinnerBoardsPager
            key={`round-${focusedCartelaNumber ?? "first"}`}
            results={results}
            context={{
              ruleKey,
              calledBalls: sliceBallsThroughWinningNumber(
                calledBalls,
                (activeRoundIndex != null
                  ? allRounds.find((r) => r.roundIndex === activeRoundIndex)?.winningBallNumber
                  : undefined) ??
                  results.find((r) => r.lastCalledNumber?.number != null)?.lastCalledNumber?.number,
              ),
              winningBallNumber:
                (activeRoundIndex != null
                  ? allRounds.find((r) => r.roundIndex === activeRoundIndex)?.winningBallNumber
                  : undefined) ??
                results.find((r) => r.lastCalledNumber?.number != null)?.lastCalledNumber?.number ??
                null,
            }}
            pendingNumbers={pendingNumbers}
            initialCartelaNumber={focusedCartelaNumber}
            isLoading={isLoadingResults}
            onPendingChipTap={retryAll}
            onUserInteract={markInteracted}
          />
        )}
      </div>
    </BottomSheet>
  );
}
