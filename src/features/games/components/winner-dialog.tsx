"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Award, Eye, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Spinner } from "@/components/ui/spinner";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import {
  useBigGameSlotRoundWinnersQuery,
  useChainRoundsQuery,
  useChainRoundWinnersQuery,
} from "../games.queries";
import type { SessionWinnerResult } from "../games.types";
import type { WinnerPatternContext } from "../winner-pattern-cells";
import { WinnerBoardsPager } from "./winner-boards-pager";

interface WinnerDialogProps {
  results: SessionWinnerResult[];
  sessionId?: string;
  slotId?: string | null;
  isChainGame?: boolean;
  isBigGame?: boolean;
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
  /** Rule of `results`' round: used to rebuild the pattern if the server sent none. */
  ruleKey?: string | null;
  /** Session called balls: the pattern fallback uses those up to the winning ball. */
  calledBalls?: WinnerPatternContext["calledBalls"];
  onClose: () => void;
}

interface RoundEntry {
  roundIndex: number;
  prizeAmount: number;
  gameRuleKey?: string | null;
  gameRuleName?: string | null;
  winnerResults: SessionWinnerResult[];
  pendingNumbers?: number[];
}

function RoundTitle({ round }: { round: RoundEntry }) {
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
 * Bottom-sheet winning boards viewer (never a forced popup). "Round winners" shows the
 * latest result; "All Rounds" lists every decided chain / big-game round, each with a
 * View action and tappable `#N` chips that open that round's winning card(s).
 * Always renders the `BottomSheet` while mounted so loading/error states are visible
 * instead of silently disappearing.
 */
export function WinnerDialog({
  results,
  sessionId,
  slotId,
  isChainGame = false,
  isBigGame = false,
  initialRound = null,
  initialCartelaNumber = null,
  title,
  subtitle,
  pendingNumbers = [],
  isLoadingResults = false,
  onRetryResults,
  autoCloseAt = null,
  ruleKey = null,
  calledBalls = null,
  onClose,
}: WinnerDialogProps) {
  // Parents re-render on every ball; keep the timer keyed on the deadline only.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!autoCloseAt) return;
    const ms = new Date(autoCloseAt).getTime() - Date.now();
    const id = setTimeout(() => onCloseRef.current(), Math.max(0, Number.isFinite(ms) ? ms : 0));
    return () => clearTimeout(id);
  }, [autoCloseAt]);

  const t = useTranslations("arena");
  const [tab, setTab] = useState<"round" | "allRounds">(
    initialRound != null || (results.length === 0 && (isChainGame || isBigGame)) ? "allRounds" : "round",
  );
  const [viewRound, setViewRound] = useState<number | null>(initialRound);
  const [focusedCartelaNumber, setFocusedCartelaNumber] = useState<number | null>(initialCartelaNumber);
  const [prevInitialCartela, setPrevInitialCartela] = useState<number | null>(initialCartelaNumber);
  if (prevInitialCartela !== initialCartelaNumber) {
    setPrevInitialCartela(initialCartelaNumber);
    setFocusedCartelaNumber(initialCartelaNumber);
  }

  const {
    data: chainWinners,
    isLoading: chainWinnersLoading,
    isError: chainWinnersError,
    refetch: refetchChainWinners,
  } = useChainRoundWinnersQuery(sessionId, Boolean(isChainGame && sessionId));
  const {
    data: bigGameWinners,
    isLoading: bigGameWinnersLoading,
    isError: bigGameWinnersError,
    refetch: refetchBigGameWinners,
  } = useBigGameSlotRoundWinnersQuery(slotId ?? undefined, Boolean(isBigGame && slotId));
  // `round-winners` carries no rule; the chain plan names each round's pattern.
  const { data: chainPlan, refetch: refetchChainPlan } = useChainRoundsQuery(
    sessionId,
    Boolean(isChainGame && sessionId),
  );

  // If the caller opened directly on a round, ensure round-winners data is fresh.
  useEffect(() => {
    if (viewRound == null) return;
    if (isChainGame && sessionId && !chainWinners?.rounds.some((r) => r.roundIndex === viewRound)) {
      void refetchChainWinners();
    } else if (isBigGame && slotId && !bigGameWinners?.rounds.some((r) => r.roundIndex === viewRound)) {
      void refetchBigGameWinners();
    }
  }, [viewRound, isChainGame, isBigGame, sessionId, slotId, chainWinners, bigGameWinners, refetchChainWinners, refetchBigGameWinners]);

  const allRounds: RoundEntry[] = useMemo(() => {
    const rawRounds: RoundEntry[] =
      (isChainGame ? chainWinners?.rounds : isBigGame ? bigGameWinners?.rounds : null) ?? [];
    const byRound = new Map<number, RoundEntry>();

    for (const round of rawRounds) {
      const plan = chainPlan?.find((p) => p.roundIndex === round.roundIndex);
      const presentNums = new Set(round.winnerResults.map((w) => w.cartelaNumber));
      const missingFromPlan = (plan?.winners ?? [])
        .map((w) => w.cartelaNumber)
        .filter((n) => !presentNums.has(n));
      byRound.set(round.roundIndex, {
        ...round,
        gameRuleKey: round.gameRuleKey ?? plan?.gameRule?.key ?? plan?.gameRuleKey ?? null,
        gameRuleName: round.gameRuleName ?? plan?.gameRule?.name ?? plan?.gameRuleName ?? null,
        pendingNumbers: missingFromPlan,
      });
    }

    // Fallback: if `chainPlan` knows a decided round that `chainWinners` hasn't returned yet,
    // keep it visible with pendingNumbers (or `results` if it matches the latest round).
    if (isChainGame && chainPlan) {
      for (const plan of chainPlan) {
        if (!plan.isDecided || byRound.has(plan.roundIndex)) continue;
        byRound.set(plan.roundIndex, {
          roundIndex: plan.roundIndex,
          prizeAmount: Number(plan.prizeAmount ?? 0),
          gameRuleKey: plan.gameRule?.key ?? plan.gameRuleKey ?? null,
          gameRuleName: plan.gameRule?.name ?? plan.gameRuleName ?? null,
          winnerResults: [],
          pendingNumbers: (plan.winners ?? []).map((w) => w.cartelaNumber),
        });
      }
    }

    return [...byRound.values()].sort((a, b) => a.roundIndex - b.roundIndex);
  }, [isChainGame, isBigGame, chainWinners, bigGameWinners, chainPlan]);

  const hasAllRounds = allRounds.length > 0;
  const selectedRound = viewRound != null ? allRounds.find((r) => r.roundIndex === viewRound) : undefined;
  const allRoundsLoading =
    (isChainGame && chainWinnersLoading) || (isBigGame && bigGameWinnersLoading);
  const allRoundsError =
    (isChainGame && chainWinnersError) || (isBigGame && bigGameWinnersError);

  const activeResultsForRound =
    selectedRound && selectedRound.winnerResults.length > 0
      ? selectedRound.winnerResults
      : viewRound != null && results.length > 0 && (!selectedRound || selectedRound.winnerResults.length === 0)
        ? results
        : [];
  const iWon =
    results.some((r) => r.isMine) ||
    Boolean(selectedRound?.winnerResults.some((r) => r.isMine));
  const showTabs = (hasAllRounds || isChainGame || isBigGame) && results.length > 0;
  const showAllRounds =
    viewRound != null ||
    ((isChainGame || isBigGame) && (tab === "allRounds" || results.length === 0));

  const retryAll = () => {
    onRetryResults?.();
    if (isChainGame) {
      void refetchChainWinners();
      void refetchChainPlan();
    }
    if (isBigGame) void refetchBigGameWinners();
  };

  return (
    <BottomSheet
      open
      onClose={onClose}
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
                setViewRound(null);
                setTab("round");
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
                    pendingNumbers={selectedRound.pendingNumbers ?? []}
                    initialCartelaNumber={focusedCartelaNumber}
                    isLoading={allRoundsLoading || isLoadingResults}
                    onPendingChipTap={retryAll}
                    context={{ ruleKey: selectedRound.gameRuleKey ?? ruleKey, calledBalls }}
                  />
                </>
              ) : allRoundsLoading || isLoadingResults ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Spinner className="size-6" />
                  <span>{t("loadingWinner")}</span>
                </div>
              ) : results.length > 0 ? (
                <WinnerBoardsPager
                  key={`fallback-${viewRound}-${focusedCartelaNumber ?? "first"}`}
                  results={results}
                  pendingNumbers={pendingNumbers}
                  initialCartelaNumber={focusedCartelaNumber}
                  onPendingChipTap={retryAll}
                  context={{ ruleKey, calledBalls }}
                />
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
                    {t("retry")}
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
                  round.winnerResults.length > 0 || (round.pendingNumbers?.length ?? 0) > 0;
                return (
                  <div
                    key={round.roundIndex}
                    className="space-y-1.5 rounded-2xl border border-border bg-surface-raised p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-black">
                      <RoundTitle round={round} />
                      <span className="shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]">
                        {formatEtb(round.prizeAmount)}
                      </span>
                    </div>
                    {!hasWinners ? (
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
                          {(round.pendingNumbers ?? []).map((n) => (
                            <button
                              key={`pending-${n}`}
                              type="button"
                              onClick={() => {
                                haptics.selection();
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
            context={{ ruleKey, calledBalls }}
            pendingNumbers={pendingNumbers}
            initialCartelaNumber={focusedCartelaNumber}
            isLoading={isLoadingResults}
            onPendingChipTap={retryAll}
          />
        )}
      </div>
    </BottomSheet>
  );
}
