"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Award, ChevronDown, ChevronUp, Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import type { BigGameRoundSummary } from "../../games.types";
import { useBigGameSlotRoundWinnersQuery } from "../../games.queries";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";

const WinnerDialog = dynamic(() => import("../winner-dialog").then((m) => m.WinnerDialog), {
  ssr: false,
});

interface BigGameRoundHistoryProps {
  slotId?: string | null;
  finishedRounds?: BigGameRoundSummary[];
}

export function BigGameRoundHistory({
  slotId,
  finishedRounds = [],
}: BigGameRoundHistoryProps) {
  const t = useTranslations("bigGameFlow");
  const arenaT = useTranslations("arena");
  const [showAllRounds, setShowAllRounds] = useState(false);
  const [selectedBoard, setSelectedBoard] = useState<{
    roundIndex: number;
    cartelaNumber: number | null;
  } | null>(null);

  const {
    data: slotWinners,
    isLoading: slotWinnersLoading,
    refetch: refetchSlotWinners,
  } = useBigGameSlotRoundWinnersQuery(
    slotId ?? undefined,
    Boolean(slotId && (showAllRounds || selectedBoard != null)),
  );

  const roundsCount = finishedRounds.length;

  const selectedRoundResults = useMemo(() => {
    if (!selectedBoard || !slotWinners?.rounds) return [];
    return (
      slotWinners.rounds.find((r) => r.roundIndex === selectedBoard.roundIndex)?.winnerResults ?? []
    );
  }, [selectedBoard, slotWinners]);

  if (roundsCount === 0) return null;

  const openRoundBoard = (roundIndex: number, cartelaNumber: number | null = null) => {
    haptics.selection();
    setSelectedBoard({ roundIndex, cartelaNumber });
  };

  return (
    <>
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
              const hasWinners = hasDetailedWinners || hasSummaryWinners;

              return (
                <div
                  key={round.roundIndex}
                  className="rounded-2xl border border-border/80 bg-surface-raised p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-black">
                    <span>{arenaT("roundNumber", { round: round.roundIndex })}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-amber-600 dark:text-[#F5C542] tabular-nums">
                        {formatEtb(Number(round.prizeAmount))}
                      </span>
                      {hasWinners && slotId && (
                        <button
                          type="button"
                          onClick={() => openRoundBoard(round.roundIndex, null)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F5C542] px-2 py-0.5 text-[10px] font-black text-[#2B0A57] active:scale-95"
                        >
                          <Eye className="h-3 w-3" />
                          {arenaT("view")}
                        </button>
                      )}
                    </div>
                  </div>

                  {hasDetailedWinners ? (
                    <div className="space-y-1">
                      {round.winnerResults.map((w) => (
                        <button
                          key={w.gameCartelaId}
                          type="button"
                          onClick={() => openRoundBoard(round.roundIndex, w.cartelaNumber)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left text-[11px] tabular-nums transition hover:border-amber-500/60 active:scale-[0.99]"
                        >
                          <span className="truncate font-bold text-foreground">
                            🏆 #{w.cartelaNumber}{" "}
                            {w.isMine ? `(${arenaT("yours")})` : w.phoneNumber ? `· ${w.phoneNumber}` : ""}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 font-black text-emerald-600 dark:text-emerald-400">
                            <span>{formatEtb(Number(w.amount))}</span>
                            <Eye className="h-3 w-3 text-amber-500" />
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : hasSummaryWinners ? (
                    <div className="space-y-1">
                      {round.winners.map((w, idx) => (
                        <button
                          key={`${w.cartelaNumber}-${idx}`}
                          type="button"
                          onClick={() => openRoundBoard(round.roundIndex, w.cartelaNumber)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left text-[11px] tabular-nums transition hover:border-amber-500/60 active:scale-[0.99]"
                        >
                          <span className="truncate font-bold text-foreground">
                            🏆 #{w.cartelaNumber} {w.fullName ? `· ${w.fullName}` : ""}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 font-black text-emerald-600 dark:text-emerald-400">
                            <span>{formatEtb(Number(w.amount))}</span>
                            <Eye className="h-3 w-3 text-amber-500" />
                          </span>
                        </button>
                      ))}
                    </div>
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

      {selectedBoard && (
        <WinnerDialog
          results={selectedRoundResults}
          slotId={slotId}
          isBigGame
          initialRound={selectedBoard.roundIndex}
          initialCartelaNumber={selectedBoard.cartelaNumber}
          isLoadingResults={slotWinnersLoading}
          onRetryResults={() => void refetchSlotWinners()}
          title={arenaT("roundWinnersTitle", { round: selectedBoard.roundIndex })}
          onClose={() => setSelectedBoard(null)}
        />
      )}
    </>
  );
}
