"use client";

import React from "react";
import { Award, Ban, CheckCircle2, Layers } from "lucide-react";
import { useLocale } from "next-intl";
import type { GameSession } from "../games.types";
import { useChainRoundsQuery } from "../games.queries";
import { getLocalizedRuleName } from "../patterns/game-rule-catalog";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";

interface ChainRoundLadderProps {
  session: GameSession;
}

export function ChainRoundLadder({ session }: ChainRoundLadderProps) {
  const locale = useLocale();
  const { data: fetched } = useChainRoundsQuery(session.id, Boolean(session.isChainGame));

  if (!session.isChainGame) return null;

  const roundResults =
    fetched && fetched.rounds.length > 0 ? fetched.rounds : (session.roundResults ?? []);
  const roundCount = Math.max(1, fetched?.roundCount ?? session.roundCount ?? roundResults.length ?? 1);
  const currentRound = Math.max(
    1,
    fetched?.currentRound ?? session.roundIndex ?? session.currentRound ?? 1,
  );
  const currentPrize =
    fetched?.currentRoundPrizeAmount || session.roundPrizeAmount || session.prizePool || 0;

  return (
    <div className="rounded-3xl border border-purple-500/30 bg-card p-3.5 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-purple-600 dark:text-amber-400" />
          <span className="text-xs font-black text-foreground">
            Chain Game · Round {currentRound} / {roundCount}
          </span>
        </div>
        <span className="text-[11px] font-black text-amber-500 tabular-nums">
          Pool: {formatMoney(currentPrize)} {CURRENCY}
        </span>
      </div>

      {/* Round Steps */}
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">
        {Array.from({ length: roundCount }, (_, idx) => {
          const roundNum = idx + 1;
          const result = roundResults.find((r) => r.roundIndex === roundNum);
          const stateUpper = String(result?.state || "").toUpperCase();
          const isForfeited = stateUpper === "FORFEITED" || stateUpper === "SKIPPED";
          const isWon = stateUpper === "WON" || stateUpper === "FINISHED" || Boolean(result?.winners?.length);
          const isCurrent = roundNum === currentRound && !isWon && !isForfeited;

          return (
            <div
              key={roundNum}
              className={`rounded-xl border px-2 py-1.5 text-center text-[10px] font-black tabular-nums ${
                isCurrent
                  ? "border-amber-500 bg-amber-500/20 text-amber-600 dark:text-amber-300 ring-1 ring-amber-500/40"
                  : isForfeited
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-500 line-through opacity-75"
                    : isWon
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-border bg-surface-raised text-muted-foreground"
              }`}
            >
              <div className="flex items-center justify-center gap-1">
                {isForfeited ? (
                  <Ban className="h-3 w-3" />
                ) : isWon ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : null}
                <span>R{roundNum}</span>
              </div>
              {(result?.prizeAmount ?? session.roundPrizes?.[idx]) !== undefined && (
                <p className="mt-0.5 truncate text-[9px] opacity-80">
                  {Number(result?.prizeAmount ?? session.roundPrizes?.[idx] ?? 0).toLocaleString()}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Finished Rounds Summary */}
      {roundResults.some((r) => Boolean(r.finalizedAt) || (r.winners && r.winners.length > 0) || r.state === "FORFEITED") && (
        <div className="space-y-1 border-t border-border pt-2">
          {roundResults
            .filter((r) => Boolean(r.finalizedAt) || (r.winners && r.winners.length > 0) || r.state === "FORFEITED")
            .slice(-3)
            .map((res) => {
              const isForfeited = String(res.state || "").toUpperCase() === "FORFEITED";
              const ruleLabel = getLocalizedRuleName(
                res.gameRuleKey ?? res.gameRule?.key,
                locale,
                res.gameRuleName ?? res.gameRule?.name,
              );
              return (
                <div
                  key={res.roundIndex}
                  className={`flex items-center justify-between text-[11px] ${
                    isForfeited ? "text-rose-500 line-through opacity-75" : ""
                  }`}
                >
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Award className="h-3 w-3 text-amber-500" />
                    <span>
                      R{res.roundIndex} ({ruleLabel})
                    </span>
                  </span>
                  <span className="font-bold text-foreground tabular-nums">
                    {res.winners && res.winners.length > 0
                      ? res.winners.map((w) => `#${w.cartelaNumber}`).join(", ")
                      : res.state}
                  </span>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
