"use client";

import React from "react";
import { useLocale, useTranslations } from "next-intl";
import type { BigGameRoundSummary, GameSession } from "../../games.types";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";
import { RulePatternPopover } from "../top-bar/rule-pattern-popover";
import { formatEtb } from "@/lib/utils/money.util";

interface BigGameMetadataSectionProps {
  session: GameSession;
  finishedRounds?: BigGameRoundSummary[];
  compact?: boolean;
}

function formatLocalDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

export function BigGameMetadataSection({
  session,
  finishedRounds = [],
  compact = false,
}: BigGameMetadataSectionProps) {
  const t = useTranslations("bigGameFlow");
  const locale = useLocale();

  const rule = session.gameRule?.key ?? session.ruleType ?? "ONE_LINE";
  const ruleName = getLocalizedRuleName(rule, locale, session.gameRule?.name);
  const activeRound = session.roundIndex ?? 1;
  const roundPrizes = session.roundPrizes ?? [];
  const hasMultipleRounds = Boolean(session.roundCount && session.roundCount > 1);

  const finishedMap = new Map<number, BigGameRoundSummary>();
  finishedRounds.forEach((r) => finishedMap.set(r.roundIndex, r));

  return (
    <div className="space-y-2.5 pt-1 text-xs">
      {/* Rule Highlight Row */}
      {ruleName && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3 py-2">
          <span className="font-bold text-muted-foreground">{t("rule")}</span>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-black text-amber-700 dark:text-[#F5C542]">{ruleName}</span>
            <RulePatternPopover ruleKey={rule} ruleName={ruleName} />
          </div>
        </div>
      )}

      {/* Total Jackpot / Fixed Prize */}
      {session.fixedPrizeAmount != null && (
        <div className="flex items-center justify-between py-1">
          <span className="font-medium text-muted-foreground">{t("totalPrize")}</span>
          <span className="font-black text-foreground tabular-nums">
            {formatEtb(Number(session.fixedPrizeAmount))}
          </span>
        </div>
      )}

      {/* Multi-round Prizes Breakdown */}
      {hasMultipleRounds && roundPrizes.length > 1 ? (
        <div className="space-y-1.5 rounded-2xl border border-border/60 bg-surface-raised/60 p-2.5">
          {roundPrizes.map((prize, idx) => {
            const roundNumber = idx + 1;
            const isCurrent = roundNumber === activeRound;
            const isPast = roundNumber < activeRound;
            const finished = finishedMap.get(roundNumber);
            const winnerNames = finished?.winners
              ?.map((w) => w.fullName?.trim() || `#${w.cartelaNumber}`)
              .filter(Boolean)
              .join(", ");

            return (
              <div
                key={roundNumber}
                className={compact ? "text-[11px]" : "text-xs"}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={
                      isCurrent
                        ? "font-black text-amber-600 dark:text-[#F5C542]"
                        : isPast
                          ? "font-medium text-muted-foreground/80 line-through"
                          : "font-medium text-muted-foreground"
                    }
                  >
                    {t("roundPrize", { round: roundNumber })}
                  </span>
                  <span
                    className={
                      isCurrent
                        ? "font-black text-amber-600 dark:text-[#F5C542] tabular-nums"
                        : "font-bold text-foreground tabular-nums"
                    }
                  >
                    {formatEtb(Number(prize))}
                  </span>
                </div>
                {isPast && (
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {winnerNames ? t("wonBy", { names: winnerNames }) : t("noWinner")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : session.roundPrizeAmount != null ? (
        <div className="flex items-center justify-between py-1">
          <span className="font-medium text-muted-foreground">{t("thisRoundPrize")}</span>
          <span className="font-black text-foreground tabular-nums">
            {formatEtb(Number(session.roundPrizeAmount))}
          </span>
        </div>
      ) : null}

      {/* Entry Fee */}
      <div className="flex items-center justify-between py-1">
        <span className="font-medium text-muted-foreground">{t("entryFee")}</span>
        <span className="font-black text-foreground tabular-nums">
          {formatEtb(session.entryFee)}
        </span>
      </div>

      {/* Start Time */}
      {session.scheduledStartAt && (
        <div className="flex items-center justify-between py-1">
          <span className="font-medium text-muted-foreground">{t("playStartTime")}</span>
          <span className="font-bold text-foreground tabular-nums">
            {formatLocalDateTime(session.scheduledStartAt)}
          </span>
        </div>
      )}
    </div>
  );
}
