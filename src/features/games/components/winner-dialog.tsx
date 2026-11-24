"use client";

import { useEffect, useMemo, useState } from "react";
import { Award, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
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
    <div className="mx-auto w-full max-w-[240px]">
      <div className="mb-1 grid grid-cols-5 gap-[3px]">
        {BINGO_LETTERS.map((l) => (
          <div
            key={l}
            className="flex h-6 items-center justify-center rounded text-xs font-black"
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
                  ? "bg-amber-400 text-slate-950 ring-2 ring-amber-600"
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

/** Round result: winning card(s) with pattern highlights, winning ball, payout, and all-rounds tabs for Chain/Big Game. */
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

  const iWon = ordered.some((r) => r.isMine);
  const myTotal = ordered.filter((r) => r.isMine).reduce((sum, r) => sum + r.amount, 0);

  useEffect(() => {
    if (!iWon) return;
    haptics.notification("success");
    fireConfetti({ particleCount: 140, spread: 80, origin: { y: 0.5 } });
  }, [iWon]);

  if (ordered.length === 0) return null;
  const current = ordered[Math.min(index, ordered.length - 1)];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-in fade-in-0"
      role="dialog"
      aria-modal="true"
      aria-label={iWon ? t("youWon") : t("roundWinners")}
    >
      <div className="relative max-h-[88vh] w-full max-w-sm space-y-4 overflow-y-auto rounded-3xl border-2 border-amber-400 bg-card p-5 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        <div>
          <p className="text-4xl" aria-hidden>
            {iWon ? "🏆" : "🎉"}
          </p>
          <h2 className="mt-1 text-xl font-black text-amber-600 dark:text-amber-400">
            {iWon ? t("youWon") : t("roundWinners")}
          </h2>
          {iWon && (
            <p className="text-sm font-black tabular-nums text-foreground">
              +{myTotal.toLocaleString()} {CURRENCY}
            </p>
          )}
          {ordered.length > 1 && tab === "round" && (
            <p className="mt-0.5 text-[11px] font-bold text-muted-foreground">{t("splitWin", { count: ordered.length })}</p>
          )}
        </div>

        {allRounds && allRounds.length > 1 && (
          <div className="flex rounded-xl border border-border bg-surface-raised p-1">
            <button
              type="button"
              onClick={() => setTab("round")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "round" ? "bg-amber-400 text-slate-950" : "text-muted-foreground",
              )}
            >
              {t("roundWinners")}
            </button>
            <button
              type="button"
              onClick={() => setTab("allRounds")}
              className={cn(
                "flex-1 rounded-lg py-1.5 text-[11px] font-black transition",
                tab === "allRounds" ? "bg-amber-400 text-slate-950" : "text-muted-foreground",
              )}
            >
              All Rounds ({allRounds.length})
            </button>
          </div>
        )}

        {tab === "allRounds" && allRounds ? (
          <div className="space-y-2 text-left">
            {allRounds.map((round) => (
              <div key={round.roundIndex} className="rounded-2xl border border-border bg-surface-raised p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-black">
                  <span>Round {round.roundIndex}</span>
                  <span className="text-amber-600 dark:text-amber-400 tabular-nums">
                    {round.prizeAmount.toLocaleString()} {CURRENCY}
                  </span>
                </div>
                {round.winnerResults.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">{t("noWinnerTitle")}</p>
                ) : (
                  <div className="space-y-1">
                    {round.winnerResults.map((w) => (
                      <div
                        key={w.gameCartelaId}
                        className="flex items-center justify-between rounded-xl border border-border bg-card px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="flex items-center gap-1 font-bold tabular-nums">
                          <Award className="h-3 w-3 text-amber-500" />#{w.cartelaNumber}
                          {w.isMine ? ` (${t("yours")})` : w.phoneNumber ? ` · ${w.phoneNumber}` : ""}
                        </span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {w.amount.toLocaleString()} {CURRENCY}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="space-y-3 rounded-2xl border border-border bg-surface-raised p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="rounded-md border border-border bg-card px-2 py-0.5 font-black tabular-nums">
                  #{current.cartelaNumber}
                  {current.isMine && <span className="ml-1 text-emerald-600 dark:text-emerald-400">· {t("yours")}</span>}
                </span>
                <span className="font-black tabular-nums text-amber-600 dark:text-amber-400">
                  {current.amount.toLocaleString()} {CURRENCY}
                </span>
              </div>
              <WinnerBoard result={current} />
              {current.lastCalledNumber && (
                <p className="text-[11px] text-muted-foreground">
                  {t("winningBall")}: <strong className="text-foreground">{current.lastCalledNumber.letter}-{current.lastCalledNumber.number}</strong>
                </p>
              )}
              {current.phoneNumber && <p className="text-[11px] tabular-nums text-muted-foreground">{current.phoneNumber}</p>}
            </div>

            {ordered.length > 1 && (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  aria-label={t("previous")}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-raised disabled:opacity-30"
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
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface-raised disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-2xl bg-amber-400 text-sm font-black text-slate-950 active:scale-95"
        >
          {t("continue")}
        </button>
      </div>
    </div>
  );
}
