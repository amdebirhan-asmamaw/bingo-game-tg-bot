"use client";

import { useEffect } from "react";
import { ArrowRight, Award, LayoutGrid, Timer, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { formatEtb } from "@/lib/utils/money.util";
import type { ChainRoundResult, SessionWinnerResult } from "../../games.types";
import type { AllRoundsWinnerGroup } from "../../winner-results-display";
import { AllRoundsWinnerCards } from "./all-rounds-winner-cards";

interface RoundFinishedBannerProps {
  results: readonly SessionWinnerResult[];
  noWinner?: boolean;
  onOpenBoards?: (cartelaNumber?: number) => void;
  /** "Next game in 12s" / "Waiting for the next game…" (replaces the static hint). */
  nextGameLabel?: string;
  /** Skip the remaining review hold and move to the next game now. */
  onContinue?: () => void;
  continueLabel?: string;
  /** Chain game multi-round recap rows (final review summary). */
  chainRoundResults?: readonly ChainRoundResult[];
  chainRoundCount?: number;
  /** Chain / Big Game inline per-round winner cards (Mobile `AllRoundsWinnerCards` parity). */
  allRoundGroups?: readonly AllRoundsWinnerGroup[];
  allRoundsLoading?: boolean;
  allRoundsFailed?: boolean;
  onRetryAllRounds?: () => void;
  onOpenRoundCard?: (roundIndex: number, cartelaNumber?: number) => void;
  /**
   * Chain game: the review covers the whole chain, not one round (Mobile "Game Finished").
   * `myChainTotal` is the player's winnings summed over every round.
   */
  isChainGame?: boolean;
  myChainTotal?: number;
}

/** Condensed per-round outcome list matching Mobile `_ChainRoundsRecap`. */
function ChainRoundsRecap({
  rounds,
  roundCount,
  inverted,
}: {
  rounds: readonly ChainRoundResult[];
  roundCount: number;
  inverted: boolean;
}) {
  const t = useTranslations("arena");
  return (
    <div className="space-y-0.5 border-t border-current/10 pt-1.5">
      {rounds.map((round) => {
        const isForfeited = (round.outcome ?? round.state) === "FORFEITED";
        const numbers = (round.winners ?? []).map((w) => `#${w.cartelaNumber}`).join(" · ");
        return (
          <div key={round.roundIndex} className="flex items-center gap-1.5 text-[10px]">
            <span
              className={cn(
                "shrink-0 font-black",
                inverted ? "text-[#F5C542]" : "text-primary",
              )}
            >
              {t("roundOf", { index: round.roundIndex, count: roundCount })}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate font-bold tabular-nums",
                isForfeited
                  ? "text-muted-foreground line-through opacity-75"
                  : inverted
                    ? "text-[#F5C542]"
                    : "text-amber-700 dark:text-[#F5C542]",
              )}
            >
              {isForfeited ? t("chainRoundState.FORFEITED") : numbers || t("noWinnerTitle")}
            </span>
            <span
              className={cn(
                "shrink-0 font-black tabular-nums",
                isForfeited && "line-through opacity-70",
                inverted ? "text-emerald-300" : "text-emerald-600 dark:text-emerald-400",
              )}
            >
              {formatEtb(Number(round.prizeAmount ?? 0))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Calm inline post-game summary matching Mobile `RoundFinishedBanner`, including
 * chain rounds recap and inline `AllRoundsWinnerCards` pager for Chain/Big Games.
 */
export function RoundFinishedBanner({
  results,
  noWinner = false,
  onOpenBoards,
  nextGameLabel,
  onContinue,
  continueLabel,
  chainRoundResults = [],
  chainRoundCount,
  allRoundGroups = [],
  allRoundsLoading = false,
  allRoundsFailed = false,
  onRetryAllRounds,
  onOpenRoundCard,
  isChainGame = false,
  myChainTotal = 0,
}: RoundFinishedBannerProps) {
  const t = useTranslations("arena");
  const iWon = isChainGame ? myChainTotal > 0 : results.some((r) => r.isMine);
  const myTotal = isChainGame
    ? myChainTotal
    : results.filter((r) => r.isMine).reduce((sum, r) => sum + r.amount, 0);
  const headline = isChainGame
    ? `${noWinner ? t("noWinnerTitle") : t("gameFinished")}${iWon ? ` · ${t("youWon")} +${formatEtb(myTotal)}` : ""}`
    : noWinner
      ? t("noWinnerTitle")
      : iWon
        ? `${t("youWon")} +${formatEtb(myTotal)}`
        : t("roundFinishedTitle");
  const showAllRoundsSection = allRoundGroups.length > 0 || allRoundsLoading || allRoundsFailed;

  useEffect(() => {
    if (!iWon) return;
    haptics.notification("success");
    fireConfetti({ particleCount: 110, spread: 75, origin: { y: 0.45 } });
  }, [iWon]);

  return (
    <div
      className={cn(
        "rounded-2xl border p-3 shadow-sm space-y-2 animate-in fade-in-0 duration-200",
        iWon
          ? "border-[#F5C542] bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#2B0A57] text-white"
          : "border-live-cluster-border bg-live-cluster text-foreground",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
              iWon ? "bg-[#F5C542] text-[#2B0A57]" : "bg-amber-500/15 text-amber-600 dark:text-[#F5C542]",
            )}
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className={cn("truncate text-xs font-black", iWon && "text-[#F5C542]")}>
              {headline}
            </p>
            <p
              className={cn(
                "flex items-center gap-1 truncate text-[10px] tabular-nums",
                iWon ? "text-white/80" : "text-muted-foreground",
              )}
            >
              <Timer className="h-3 w-3 shrink-0" />
              {nextGameLabel ?? t("nextGameSoon")}
            </p>
          </div>
        </div>

        {(results.length > 0 || allRoundGroups.length > 0) && onOpenBoards && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onOpenBoards();
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-black transition active:scale-95",
              iWon
                ? "bg-[#F5C542] text-[#2B0A57]"
                : "border border-border bg-card text-foreground",
            )}
          >
            <LayoutGrid className="h-3 w-3" />
            <span>{t("viewBoards")}</span>
          </button>
        )}
      </div>

      {onContinue && (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onContinue();
          }}
          className={cn(
            "flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-black transition active:scale-[0.98]",
            iWon ? "bg-white/15 text-white" : "bg-emerald-600 text-white",
          )}
        >
          {continueLabel ?? t("continue")}
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}

      {results.length > 0 && !showAllRoundsSection && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {results.map((w) =>
            onOpenBoards ? (
              <button
                key={w.gameCartelaId}
                type="button"
                onClick={() => {
                  haptics.selection();
                  onOpenBoards(w.cartelaNumber);
                }}
                aria-label={`${t("viewWinningCard")} #${w.cartelaNumber}`}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black tabular-nums transition active:scale-95",
                  w.isMine
                    ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-100 dark:text-emerald-200"
                    : iWon
                      ? "border-white/25 bg-white/15 text-white hover:bg-white/25"
                      : "border-border bg-card text-foreground hover:border-amber-500/60",
                )}
              >
                <Award className="h-3 w-3 text-amber-400" />
                <span>#{w.cartelaNumber}</span>
                <span className="opacity-80">· {formatEtb(w.amount)}</span>
              </button>
            ) : (
              <span
                key={w.gameCartelaId}
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black tabular-nums",
                  w.isMine
                    ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-100 dark:text-emerald-200"
                    : iWon
                      ? "border-white/20 bg-white/10 text-white"
                      : "border-border bg-card text-foreground",
                )}
              >
                <Award className="h-3 w-3 text-amber-400" />
                <span>#{w.cartelaNumber}</span>
                <span className="opacity-80">· {formatEtb(w.amount)}</span>
              </span>
            ),
          )}
        </div>
      )}

      {chainRoundResults.length > 0 && (
        <ChainRoundsRecap
          rounds={chainRoundResults}
          roundCount={chainRoundCount ?? chainRoundResults.length}
          inverted={iWon}
        />
      )}

      {showAllRoundsSection && (
        <AllRoundsWinnerCards
          groups={allRoundGroups}
          isLoading={allRoundsLoading}
          hasError={allRoundsFailed}
          onRetry={onRetryAllRounds}
          onOpenCard={onOpenRoundCard}
          inverted={iWon}
        />
      )}
    </div>
  );
}
