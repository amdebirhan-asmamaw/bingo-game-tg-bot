"use client";

import React from "react";
import { Award, CheckCircle2, Layers } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { GameSession } from "../games.types";
import { useChainRoundsQuery } from "../games.queries";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { CURRENCY } from "@/lib/utils/money.util";

interface ChainRoundLadderProps {
  session: GameSession;
}

export function ChainRoundLadder({ session }: ChainRoundLadderProps) {
  const locale = useLocale();
  const t = useTranslations("arena");
  const { data: fetchedRounds = [] } = useChainRoundsQuery(
    session.id,
    Boolean(session.isChainGame),
  );

  if (!session.isChainGame) return null;

  const roundCount = Math.max(1, session.roundCount ?? 1);
  const currentRound = Math.max(1, session.roundIndex ?? session.currentRound ?? 1);
  const roundResults =
    fetchedRounds.length > 0 ? fetchedRounds : (session.roundResults ?? []);

  return (
    <div className="rounded-3xl border border-purple-500/30 bg-card p-3.5 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-purple-600 dark:text-amber-400" />
          <span className="text-xs font-black text-foreground">
            {t("category.CHAIN_GAME")} · {t("roundOf", { index: currentRound, count: roundCount })}
          </span>
        </div>
        <span className="text-[11px] font-black text-amber-500 tabular-nums">
          {t("prizePool")}: {Number(session.roundPrizeAmount ?? session.prizePool ?? 0).toLocaleString()}{" "}
          {CURRENCY}
        </span>
      </div>

      {/* Round Steps */}
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
        {Array.from({ length: roundCount }, (_, idx) => {
          const roundNum = idx + 1;
          const result = roundResults.find((r) => r.roundIndex === roundNum);
          const isCurrent = roundNum === currentRound && !result;
          const isDone = Boolean(result) || roundNum < currentRound;

          return (
            <div
              key={roundNum}
              className={`rounded-xl border px-2 py-1.5 text-center text-[10px] font-black tabular-nums ${
                isCurrent
                  ? "border-amber-500 bg-amber-500/20 text-amber-600 dark:text-amber-300 ring-1 ring-amber-500/40"
                  : isDone
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-border bg-surface-raised text-muted-foreground"
              }`}
            >
              <div className="flex items-center justify-center gap-1">
                {isDone && <CheckCircle2 className="h-3 w-3" />}
                <span>R{roundNum}</span>
              </div>
              {session.roundPrizes?.[idx] !== undefined && (
                <p className="mt-0.5 truncate text-[9px] opacity-80">
                  {Number(session.roundPrizes[idx]).toLocaleString()}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Finished Rounds Summary */}
      {roundResults.length > 0 && (
        <div className="space-y-1 border-t border-border pt-2">
          {roundResults.slice(-2).map((res) => (
            <div
              key={res.roundIndex}
              className="flex items-center justify-between text-[11px]"
            >
              <span className="flex items-center gap-1 text-muted-foreground">
                <Award className="h-3 w-3 text-amber-500" />
                <span>
                  R{res.roundIndex} (
                  {getLocalizedRuleName(res.gameRule?.key ?? res.gameRuleKey, locale, res.gameRule?.name ?? res.gameRuleName)})
                </span>
              </span>
              <span className="font-bold text-foreground tabular-nums">
                {res.winners && res.winners.length > 0
                  ? res.winners.map((w) => `#${w.cartelaNumber}`).join(", ")
                  : res.outcome}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
