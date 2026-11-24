"use client";

import React, { useState } from "react";
import { Award, ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BigGameRoundSummary } from "../../games.types";
import { useBigGameSlotRoundWinnersQuery } from "../../games.queries";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

interface BigGameRoundHistoryProps {
  slotId?: string | null;
  finishedRounds?: BigGameRoundSummary[];
}

export function BigGameRoundHistory({
  slotId,
  finishedRounds = [],
}: BigGameRoundHistoryProps) {
  const t = useTranslations("bigGameFlow");
  const [showAllRounds, setShowAllRounds] = useState(false);

  const { data: slotWinners } = useBigGameSlotRoundWinnersQuery(
    slotId ?? undefined,
    Boolean(slotId && showAllRounds),
  );

  const roundsCount = finishedRounds.length;
  if (roundsCount === 0) return null;

  return (
    <section className="rounded-3xl border border-border bg-card p-4 space-y-3 shadow-xs">
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          setShowAllRounds((prev) => !prev);
        }}
        className="flex w-full items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-[#F5C542]">
            <Award className="h-4 w-4" />
          </span>
          <span className="text-xs font-black uppercase tracking-wider text-foreground">
            {t("completedRounds", { count: roundsCount })}
          </span>
        </div>
        {showAllRounds ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {showAllRounds && (
        <div className="space-y-2 pt-1">
          {(slotWinners?.rounds ?? finishedRounds).map((round) => {
            const hasDetailedWinners =
              "winnerResults" in round &&
              Array.isArray(round.winnerResults) &&
              round.winnerResults.length > 0;
            const hasSummaryWinners =
              "winners" in round &&
              Array.isArray(round.winners) &&
              round.winners.length > 0;

            return (
              <div
                key={round.roundIndex}
                className="rounded-2xl border border-border/80 bg-surface-raised p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-black">
                  <span>Round {round.roundIndex}</span>
                  <span className="text-amber-600 dark:text-[#F5C542] tabular-nums">
                    {Number(round.prizeAmount).toLocaleString()} {CURRENCY}
                  </span>
                </div>

                {hasDetailedWinners ? (
                  round.winnerResults.map((w) => (
                    <p key={w.gameCartelaId} className="text-[11px] text-foreground tabular-nums">
                      🏆 #{w.cartelaNumber}{" "}
                      {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""} —{" "}
                      {Number(w.amount).toLocaleString()} {CURRENCY}
                    </p>
                  ))
                ) : hasSummaryWinners ? (
                  round.winners.map((w, idx) => (
                    <p key={idx} className="text-[11px] text-foreground tabular-nums">
                      🏆 #{w.cartelaNumber} {w.fullName ? `· ${w.fullName}` : ""} —{" "}
                      {Number(w.amount).toLocaleString()} {CURRENCY}
                    </p>
                  ))
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {round.status || t("noWinner")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
