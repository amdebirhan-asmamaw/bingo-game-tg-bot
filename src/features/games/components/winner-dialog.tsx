"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Award, Eye } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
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
  /** Overrides the sheet title (e.g. "Round 2 winners"). */
  title?: string;
  /** Overrides the sheet subtitle (e.g. "Round 2 of 3"). */
  subtitle?: string;
  /** Round winners whose board row hasn't arrived yet. */
  pendingNumbers?: readonly number[];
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
 * View action that opens that round's winning card(s) — mobile `AllRoundsWinnerCards`.
 */
export function WinnerDialog({
  results,
  sessionId,
  slotId,
  isChainGame = false,
  isBigGame = false,
  initialRound = null,
  title,
  subtitle,
  pendingNumbers = [],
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
    initialRound != null || results.length === 0 ? "allRounds" : "round",
  );
  const [viewRound, setViewRound] = useState<number | null>(initialRound);

  const { data: chainWinners } = useChainRoundWinnersQuery(sessionId, Boolean(isChainGame && sessionId));
  const { data: bigGameWinners } = useBigGameSlotRoundWinnersQuery(
    slotId ?? undefined,
    Boolean(isBigGame && slotId),
  );
  // `round-winners` carries no rule; the chain plan names each round's pattern.
  const { data: chainPlan } = useChainRoundsQuery(sessionId, Boolean(isChainGame && sessionId));
  const allRounds: RoundEntry[] = useMemo(() => {
    const rounds: RoundEntry[] =
      (isChainGame ? chainWinners?.rounds : isBigGame ? bigGameWinners?.rounds : null) ?? [];
    return rounds.map((round) => {
      if (round.gameRuleKey || !chainPlan) return round;
      const plan = chainPlan.find((p) => p.roundIndex === round.roundIndex);
      return plan
        ? {
            ...round,
            gameRuleKey: plan.gameRule?.key ?? plan.gameRuleKey,
            gameRuleName: plan.gameRule?.name ?? plan.gameRuleName,
          }
        : round;
    });
  }, [isChainGame, isBigGame, chainWinners, bigGameWinners, chainPlan]);
  const hasAllRounds = allRounds.length > 0;
  const selectedRound = viewRound != null ? allRounds.find((r) => r.roundIndex === viewRound) : undefined;

  if (results.length === 0 && !hasAllRounds) return null;
  const iWon = results.some((r) => r.isMine) || Boolean(selectedRound?.winnerResults.some((r) => r.isMine));
  const showTabs = hasAllRounds && results.length > 0;
  const showAllRounds = hasAllRounds && (tab === "allRounds" || results.length === 0);

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={title ?? (iWon ? t("youWon") : t("roundWinners"))}
      subtitle={
        subtitle ?? (!showAllRounds && results.length > 1 ? t("splitWin", { count: results.length }) : undefined)
      }
    >
      <div className="space-y-3">
        {showTabs && (
          <div className="flex rounded-xl border border-border bg-surface-raised p-1">
            <button
              type="button"
              onClick={() => setTab("round")}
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
              }}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "allRounds" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {t("allRoundsCount", { count: allRounds.length })}
            </button>
          </div>
        )}

        {showAllRounds ? (
          selectedRound ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setViewRound(null)}
                className="inline-flex items-center gap-1 text-[11px] font-black text-muted-foreground active:scale-95"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t("allRoundsCount", { count: allRounds.length })}
              </button>
              <div className="flex items-center justify-between gap-2 text-xs font-black">
                <RoundTitle round={selectedRound} />
                <span className="shrink-0 tabular-nums text-amber-600 dark:text-[#F5C542]">
                  {formatEtb(selectedRound.prizeAmount)}
                </span>
              </div>
              <WinnerBoardsPager
                key={selectedRound.roundIndex}
                results={selectedRound.winnerResults}
                context={{ ruleKey: selectedRound.gameRuleKey, calledBalls }}
              />
            </div>
          ) : (
            <div className="space-y-2">
              {allRounds.map((round) => {
                const hasWinners = round.winnerResults.length > 0;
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
                            <div
                              key={w.gameCartelaId}
                              className="flex items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1 text-[11px]"
                            >
                              <span className="flex min-w-0 items-center gap-1 truncate font-bold tabular-nums">
                                <Award className="h-3 w-3 shrink-0 text-amber-500" />#{w.cartelaNumber}
                                {w.isMine ? ` (${t("yours")})` : w.phoneNumber ? ` · ${w.phoneNumber}` : ""}
                              </span>
                              <span className="shrink-0 font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                                {formatEtb(w.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewRound(round.roundIndex)}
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
          <WinnerBoardsPager results={results} context={{ ruleKey, calledBalls }} pendingNumbers={pendingNumbers} />
        )}
      </div>
    </BottomSheet>
  );
}
