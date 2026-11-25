"use client";

import { useMemo, useState } from "react";
import { Award, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";
import { CURRENCY } from "@/lib/utils/money.util";
import { useBigGameSlotRoundWinnersQuery, useChainRoundWinnersQuery } from "../games.queries";
import type { SessionWinnerResult } from "../games.types";

interface WinnerDialogProps {
  results: SessionWinnerResult[];
  sessionId?: string;
  slotId?: string | null;
  isChainGame?: boolean;
  isBigGame?: boolean;
  onClose: () => void;
}

function WinnerBoard({ result }: { result: SessionWinnerResult }) {
  const t = useTranslations("arena");
  const cells = useMemo(() => flattenCartelaMatrix(result.matrix), [result.matrix]);
  const pattern = useMemo(() => new Set(result.winningCellIndices), [result.winningCellIndices]);
  return (
    <div className="mx-auto w-full max-w-[230px]">
      <div className="mb-1 grid grid-cols-5 gap-[3px]">
        {BINGO_LETTERS.map((l) => (
          <div
            key={l}
            className="flex h-5 items-center justify-center rounded text-[11px] font-black"
            style={{ color: BINGO_COLUMN_COLORS[l], backgroundColor: `${BINGO_COLUMN_COLORS[l]}29` }}
          >
            {l}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-[3px]">
        {cells.map((num, idx) => {
          const isFree = idx === FREE_CELL_INDEX;
          const isBall = idx === result.winningBallCellIndex;
          return (
            <div
              key={idx}
              className={cn(
                "flex aspect-square items-center justify-center rounded-md text-[11px] font-bold tabular-nums",
                isBall
                  ? "bg-[#F5C542] text-[#2B0A57] ring-1 ring-amber-600 font-black"
                  : pattern.has(idx)
                    ? "bg-emerald-600 text-white"
                    : isFree
                      ? "bg-emerald-600/30 text-emerald-800 dark:text-emerald-200"
                      : "border border-border bg-surface-raised text-muted-foreground",
              )}
            >
              {isFree ? <span className="text-[8px] font-black">{t("free")}</span> : num}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Optional bottom-sheet winning boards viewer opened from `RoundFinishedBanner`
 * when the player taps `View Boards` (never forced as a blocking center popup).
 */
export function WinnerDialog({
  results,
  sessionId,
  slotId,
  isChainGame = false,
  isBigGame = false,
  onClose,
}: WinnerDialogProps) {
  const t = useTranslations("arena");
  const ordered = useMemo(() => [...results].sort((a, b) => Number(b.isMine) - Number(a.isMine)), [results]);
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState<"round" | "allRounds">("round");

  const { data: chainWinners } = useChainRoundWinnersQuery(sessionId, Boolean(isChainGame && sessionId));
  const { data: bigGameWinners } = useBigGameSlotRoundWinnersQuery(
    slotId ?? undefined,
    Boolean(isBigGame && slotId),
  );
  const allRounds = isChainGame ? chainWinners?.rounds : isBigGame ? bigGameWinners?.rounds : undefined;

  if (ordered.length === 0) return null;
  const iWon = ordered.some((r) => r.isMine);
  const current = ordered[Math.min(index, ordered.length - 1)];

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={iWon ? t("youWon") : t("roundWinners")}
      subtitle={ordered.length > 1 ? t("splitWin", { count: ordered.length }) : undefined}
    >
      <div className="space-y-3">
        {allRounds && allRounds.length > 1 && (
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
              onClick={() => setTab("allRounds")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "allRounds" ? "bg-[#F5C542] text-[#2B0A57]" : "text-muted-foreground",
              )}
            >
              {t("allRoundsCount", { count: allRounds.length })}
            </button>
          </div>
        )}

        {tab === "allRounds" && allRounds ? (
          <div className="space-y-2">
            {allRounds.map((round) => (
              <div key={round.roundIndex} className="rounded-2xl border border-border bg-surface-raised p-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs font-black">
                  <span>{t("roundNumber", { round: round.roundIndex })}</span>
                  <span className="text-amber-600 dark:text-[#F5C542] tabular-nums">
                    {round.prizeAmount.toLocaleString()} {CURRENCY}
                  </span>
                </div>
                {round.winnerResults.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">{t("noWinnerTitle")}</p>
                ) : (
                  round.winnerResults.map((w) => (
                    <div
                      key={w.gameCartelaId}
                      className="flex items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1 text-[11px]"
                    >
                      <span className="flex items-center gap-1 font-bold tabular-nums">
                        <Award className="h-3 w-3 text-amber-500" />#{w.cartelaNumber}
                        {w.isMine ? ` (${t("yours")})` : w.phoneNumber ? ` · ${w.phoneNumber}` : ""}
                      </span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {w.amount.toLocaleString()} {CURRENCY}
                      </span>
                    </div>
                  ))
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="space-y-2.5 rounded-2xl border border-border bg-surface-raised p-3 text-center">
              <div className="flex items-center justify-between text-xs">
                <span className="rounded-md border border-border bg-card px-2 py-0.5 font-black tabular-nums">
                  #{current.cartelaNumber}
                  {current.isMine && (
                    <span className="ml-1 text-emerald-600 dark:text-emerald-400">· {t("yours")}</span>
                  )}
                </span>
                <span className="font-black tabular-nums text-amber-600 dark:text-[#F5C542]">
                  {current.amount.toLocaleString()} {CURRENCY}
                </span>
              </div>
              <WinnerBoard result={current} />
              {current.lastCalledNumber && (
                <p className="text-[11px] text-muted-foreground">
                  {t("winningBall")}:{" "}
                  <strong className="text-foreground">
                    {current.lastCalledNumber.letter}-{current.lastCalledNumber.number}
                  </strong>
                </p>
              )}
              {current.phoneNumber && (
                <p className="text-[11px] tabular-nums text-muted-foreground">{current.phoneNumber}</p>
              )}
            </div>

            {ordered.length > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  aria-label={t("previous")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface-raised disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold tabular-nums">
                  {index + 1} / {ordered.length}
                </span>
                <button
                  type="button"
                  disabled={index >= ordered.length - 1}
                  onClick={() => setIndex((i) => Math.min(ordered.length - 1, i + 1))}
                  aria-label={t("next")}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface-raised disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
}
