"use client";

import { useState } from "react";
import { Award, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Spinner } from "@/components/ui/spinner";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";
import type { AllRoundsWinnerGroup } from "../../winner-results-display";

interface AllRoundsWinnerCardsProps {
  groups: readonly AllRoundsWinnerGroup[];
  isLoading?: boolean;
  hasError?: boolean;
  onRetry?: () => void;
  onOpenCard?: (roundIndex: number, cartelaNumber?: number) => void;
  inverted?: boolean;
}

/**
 * Inline round-by-round winner summary matching Mobile `AllRoundsWinnerCards`.
 * Defaults to the last round until the player switches rounds via dots or arrows.
 */
export function AllRoundsWinnerCards({
  groups,
  isLoading = false,
  hasError = false,
  onRetry,
  onOpenCard,
  inverted = false,
}: AllRoundsWinnerCardsProps) {
  const t = useTranslations("arena");
  const tCommon = useTranslations();
  const locale = useLocale();
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, groups.length - 1));
  const [userNavigated, setUserNavigated] = useState(false);

  const lastIndex = Math.max(0, groups.length - 1);
  const nextMaxRound = groups.length > 0 ? groups[lastIndex].roundIndex : 0;
  const [prevMaxRound, setPrevMaxRound] = useState<number>(nextMaxRound);
  if (nextMaxRound > prevMaxRound) {
    setPrevMaxRound(nextMaxRound);
    setUserNavigated(false);
    setSelectedIndex(lastIndex);
  } else if (nextMaxRound < prevMaxRound) {
    setPrevMaxRound(nextMaxRound);
  }

  const activeIndex = userNavigated ? Math.min(selectedIndex, lastIndex) : lastIndex;
  const activeGroup = groups[activeIndex];

  const selectRoundIndex = (next: number) => {
    haptics.selection();
    setUserNavigated(true);
    setSelectedIndex(Math.max(0, Math.min(lastIndex, next)));
  };

  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex items-center justify-between gap-2">
        <p
          className={cn(
            "text-[10px] font-black uppercase tracking-wide",
            inverted ? "text-white/80" : "text-muted-foreground",
          )}
        >
          {t("allRoundsWinnersTitle")}
        </p>
        {groups.length > 1 && (
          <div className="flex items-center gap-1" role="tablist" aria-label={t("allRoundsWinnersTitle")}>
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => selectRoundIndex(activeIndex - 1)}
              aria-label={t("previous")}
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded-full disabled:opacity-35",
                inverted ? "bg-white/15 text-white" : "bg-card text-foreground border border-border",
              )}
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            {groups.map((g, idx) => (
              <button
                key={g.roundIndex}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={t("roundNumber", { round: g.roundIndex })}
                onClick={() => selectRoundIndex(idx)}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  idx === activeIndex
                    ? cn("w-3.5", inverted ? "bg-[#F5C542]" : "bg-primary")
                    : cn("w-1.5", inverted ? "bg-white/30" : "bg-muted-foreground/35"),
                )}
              />
            ))}
            <button
              type="button"
              disabled={activeIndex >= lastIndex}
              onClick={() => selectRoundIndex(activeIndex + 1)}
              aria-label={t("next")}
              className={cn(
                "flex h-5 w-5 items-center justify-center rounded-full disabled:opacity-35",
                inverted ? "bg-white/15 text-white" : "bg-card text-foreground border border-border",
              )}
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {hasError && groups.length > 0 && onRetry && (
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <span className={inverted ? "text-rose-200" : "text-rose-600 dark:text-rose-400"}>
            {t("winnerResultsLoadFailed")}
          </span>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onRetry();
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5C542] px-2 py-0.5 text-[10px] font-black text-[#2B0A57] active:scale-95"
          >
            <RefreshCw className="h-3 w-3" />
            {tCommon("retry")}
          </button>
        </div>
      )}

      {isLoading && groups.length === 0 ? (
        <div className="flex items-center gap-2 py-1 text-[11px] opacity-80">
          <Spinner className="size-4" />
          <span>{t("loadingWinner")}</span>
        </div>
      ) : hasError && groups.length === 0 ? (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className={inverted ? "text-rose-200" : "text-rose-600 dark:text-rose-400"}>
            {t("winnerResultsLoadFailed")}
          </span>
          {onRetry && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onRetry();
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#F5C542] px-2 py-0.5 text-[10px] font-black text-[#2B0A57] active:scale-95"
            >
              <RefreshCw className="h-3 w-3" />
              {tCommon("retry")}
            </button>
          )}
        </div>
      ) : !activeGroup ? null : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-black">
            <span className={inverted ? "text-[#F5C542]" : "text-primary"}>
              {t("roundOf", { index: activeGroup.roundIndex, count: activeGroup.roundCount })}
              {activeGroup.gameRuleKey && (
                <span className={cn("ml-1 font-bold", inverted ? "text-white/80" : "text-muted-foreground")}>
                  · {getLocalizedRuleName(activeGroup.gameRuleKey, locale, activeGroup.gameRuleName)}
                </span>
              )}
            </span>
            <span
              className={cn(
                "tabular-nums",
                inverted ? "text-[#F5C542]" : "text-amber-600 dark:text-[#F5C542]",
                activeGroup.isForfeited && "line-through opacity-70",
              )}
            >
              {formatEtb(activeGroup.prizeAmount)}
            </span>
          </div>

          {activeGroup.isForfeited ? (
            <p className={cn("text-[11px] line-through", inverted ? "text-white/70" : "text-muted-foreground")}>
              {t("chainRoundState.FORFEITED")}
            </p>
          ) : activeGroup.winnerResults.length === 0 && activeGroup.pendingNumbers.length === 0 ? (
            <p className={cn("text-[11px]", inverted ? "text-white/75" : "text-muted-foreground")}>
              {t("noWinnerTitle")}
            </p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
              {activeGroup.winnerResults.map((w) => (
                <button
                  key={`${activeGroup.roundIndex}-${w.gameCartelaId}`}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    onOpenCard?.(activeGroup.roundIndex, w.cartelaNumber);
                  }}
                  aria-label={`${t("roundNumber", { round: activeGroup.roundIndex })} · #${w.cartelaNumber}`}
                  className={cn(
                    "min-w-[168px] shrink-0 rounded-xl border p-2 text-left transition active:scale-[0.98]",
                    w.isMine
                      ? "border-emerald-400/60 bg-emerald-500/20"
                      : inverted
                        ? "border-white/20 bg-white/10 hover:bg-white/15"
                        : "border-border bg-card hover:border-amber-500/50",
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-black tabular-nums">
                    <span className="flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />
                      #{w.cartelaNumber}
                    </span>
                    <span className={inverted ? "text-[#F5C542]" : "text-emerald-600 dark:text-emerald-400"}>
                      {formatEtb(w.amount)}
                    </span>
                  </div>
                  <div
                    className={cn(
                      "mt-0.5 flex items-center justify-between gap-2 truncate text-[10px]",
                      inverted ? "text-white/75" : "text-muted-foreground",
                    )}
                  >
                    <span className="truncate">
                      {w.isMine ? t("yours") : (w.phoneNumber ?? t("winner"))}
                    </span>
                    {w.lastCalledNumber && (
                      <span className="shrink-0 font-bold tabular-nums">
                        {w.lastCalledNumber.letter}-{w.lastCalledNumber.number}
                      </span>
                    )}
                  </div>
                </button>
              ))}
              {activeGroup.pendingNumbers.map((num) => (
                <button
                  key={`${activeGroup.roundIndex}-pending-${num}`}
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    onOpenCard?.(activeGroup.roundIndex, num);
                  }}
                  className={cn(
                    "min-w-[140px] shrink-0 rounded-xl border border-dashed p-2 text-left transition active:scale-[0.98]",
                    inverted
                      ? "border-[#F5C542]/50 bg-white/10 text-white"
                      : "border-amber-500/50 bg-card text-foreground",
                  )}
                >
                  <div className="flex items-center gap-1 text-[11px] font-black tabular-nums">
                    <Award className="h-3.5 w-3.5 shrink-0 text-[#F5C542]" />#{num}
                  </div>
                  <p className={cn("mt-0.5 truncate text-[10px]", inverted ? "text-white/75" : "text-muted-foreground")}>
                    {t("loadingWinner")}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
