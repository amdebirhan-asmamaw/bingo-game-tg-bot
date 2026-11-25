"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertOctagon, Award, CheckCircle2, Hash, Layers, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  historyApi,
  type AttendedGameEntry,
  type HistoryCartelaBoard,
  type SessionWinnerResultItem,
} from "../history.api";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";

interface GameHistoryDetailModalProps {
  entry: AttendedGameEntry | null;
  onClose: () => void;
}

function MiniBoardGrid({
  cartela,
  calledSet,
  winningCellIndices,
  winningBallCellIndex,
}: {
  cartela: HistoryCartelaBoard;
  calledSet: Set<number>;
  winningCellIndices?: Set<number>;
  winningBallCellIndex?: number | null;
}) {
  const t = useTranslations();
  const cols = [
    cartela.b ?? [],
    cartela.i ?? [],
    cartela.n ?? [],
    cartela.g ?? [],
    cartela.o ?? [],
  ];
  const hasGrid = cols.every((c) => c.length === 5);
  const isBlocked = cartela.status === "BLOCKED";

  if (!hasGrid) {
    return (
      <div
        className={cn(
          "rounded-xl border px-3 py-2 text-xs font-black text-foreground space-y-1",
          isBlocked
            ? "border-rose-500/40 bg-rose-500/10"
            : "border-border bg-surface-raised",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span>
            {t("cartelaNumberLabel", { number: cartela.cartelaNumber })}
          </span>
          {cartela.isWinner ? (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
              {t("winnerBadge")}
            </span>
          ) : isBlocked ? (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[9px] font-black uppercase text-white">
              {t("blockedBadge")}
            </span>
          ) : null}
        </div>
        {isBlocked && (cartela.blockReason || cartela.activeNumberWhenBlocked != null) ? (
          <p className="text-[10px] font-medium text-rose-600 dark:text-rose-300">
            {cartela.blockReason || t("blockedCartelaDefaultReason")}
            {cartela.activeNumberWhenBlocked != null
              ? ` (#${cartela.activeNumberWhenBlocked})`
              : ""}
          </p>
        ) : null}
      </div>
    );
  }

  const headers = ["B", "I", "N", "G", "O"];

  return (
    <div
      className={cn(
        "rounded-2xl border p-2.5",
        cartela.isWinner
          ? "border-amber-400/60 bg-amber-500/10"
          : isBlocked
            ? "border-rose-500/50 bg-rose-500/10"
            : "border-border bg-surface-raised",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        <span className="text-xs font-black text-foreground tabular-nums">
          {t("cartelaNumberLabel", { number: cartela.cartelaNumber })}
        </span>
        {cartela.isWinner ? (
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
            {t("winnerBadge")}
          </span>
        ) : isBlocked ? (
          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[9px] font-black uppercase text-white">
            {t("blockedBadge")}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-5 gap-1 text-center">
        {headers.map((h) => (
          <span key={h} className="text-[9px] font-black text-muted-foreground">
            {h}
          </span>
        ))}
        {Array.from({ length: 5 }, (_, row) =>
          Array.from({ length: 5 }, (__, col) => {
            const cellIndex = row * 5 + col;
            const value = cols[col][row];
            const isFree = col === 2 && row === 2;
            const isCalled = isFree || (typeof value === "number" && calledSet.has(value));
            const isWinningCell = winningCellIndices?.has(cellIndex) ?? false;
            const isWinningBall = winningBallCellIndex === cellIndex;

            return (
              <div
                key={`${row}-${col}`}
                className={cn(
                  "flex h-6 items-center justify-center rounded text-[10px] font-bold tabular-nums",
                  isWinningBall
                    ? "bg-amber-400 text-slate-950 font-black ring-2 ring-purple-600 dark:ring-white"
                    : isWinningCell
                      ? "bg-amber-500 text-slate-950 font-black ring-1 ring-amber-300"
                      : isCalled
                        ? "bg-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                        : "bg-card text-muted-foreground",
                )}
              >
                {isFree ? "★" : (value ?? "—")}
              </div>
            );
          }),
        )}
      </div>

      {isBlocked ? (
        <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-[10px] text-rose-600 dark:text-rose-300">
          <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-bold">
              {cartela.blockReason || t("blockedCartelaDefaultReason")}
            </p>
            {cartela.activeNumberWhenBlocked != null ? (
              <p className="opacity-80 tabular-nums">
                {t("blockedAtBallNumber", { number: cartela.activeNumberWhenBlocked })}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function GameHistoryDetailModal({ entry, onClose }: GameHistoryDetailModalProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [inspectedWinner, setInspectedWinner] = useState<SessionWinnerResultItem | null>(null);

  const { data: replay, isLoading } = useQuery({
    queryKey: ["history", "replay", entry?.id],
    queryFn: () => historyApi.getSessionReplay(entry!.id),
    enabled: Boolean(entry?.id),
    staleTime: 5 * 60_000,
  });

  const winners = useMemo(() => replay?.winnerResults ?? [], [replay?.winnerResults]);
  const myTotalWinnings = useMemo(() => {
    const cents = winners
      .filter((w) => w.isMine)
      .reduce((acc, w) => acc + Math.round(Number(w.amount || 0) * 100), 0);
    return cents / 100;
  }, [winners]);

  if (!entry) return null;

  const calledSet = new Set<number>(
    (replay?.calledNumbers ?? []).map((item) => Number(item.number)),
  );
  const localizedRule = entry.gameRuleKey
    ? getLocalizedRuleName(entry.gameRuleKey, locale, entry.gameRuleName ?? undefined)
    : entry.gameRuleName;
  const winningBallNum =
    entry.winningBallNumber ??
    winners.find((w) => w.lastCalledNumber != null)?.lastCalledNumber ??
    null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-black text-foreground">
              {entry.slotName} · #{entry.playCode}
            </h3>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {new Date(entry.finishedAt).toLocaleString()}
              {localizedRule ? ` · ${localizedRule}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-surface-raised p-1.5 text-muted-foreground hover:text-foreground"
            aria-label={t("close")}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface-raised p-3 text-center">
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              {t("prizePool")}
            </span>
            <p className="mt-0.5 text-xs font-black text-amber-500 tabular-nums">
              {formatMoney(entry.prizeAmount) ?? `${entry.prizeAmount} ${CURRENCY}`}
            </p>
          </div>
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              {t("entryFee")}
            </span>
            <p className="mt-0.5 text-xs font-black text-foreground tabular-nums">
              {formatMoney(entry.entryFee) ?? `${entry.entryFee} ${CURRENCY}`}
            </p>
          </div>
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              {t("historyBallsDrawn")}
            </span>
            <p className="mt-0.5 text-xs font-black text-foreground tabular-nums">
              {replay?.calledNumbers?.length ?? entry.calledNumbersCount} / 75
            </p>
          </div>
        </div>

        {/* Personal Winnings Summary */}
        {myTotalWinnings > 0 ? (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
            <span className="font-bold text-emerald-700 dark:text-emerald-300">
              {t("historyYourWinnings")}
            </span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              +{formatMoney(myTotalWinnings)}
            </span>
          </div>
        ) : null}

        {/* Chain Game Multi-Round Breakdown */}
        {entry.roundResults && entry.roundResults.length > 0 ? (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-purple-500" aria-hidden="true" />
              <span>{t("historyChainRounds", { count: entry.roundResults.length })}</span>
            </div>
            <div className="space-y-1.5">
              {entry.roundResults.map((round) => {
                const isForfeited = round.state === "FORFEITED";
                const roundRule = round.gameRuleKey
                  ? getLocalizedRuleName(round.gameRuleKey, locale, round.gameRuleName ?? undefined)
                  : round.gameRuleName;
                return (
                  <div
                    key={round.roundIndex}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-xs",
                      isForfeited
                        ? "border-border/60 bg-surface-raised/60 opacity-65"
                        : "border-border bg-surface-raised",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "font-black text-foreground",
                          isForfeited && "line-through",
                        )}
                      >
                        R{round.roundIndex}
                        {roundRule ? ` · ${roundRule}` : ""}
                      </span>
                      <span className="text-[10px] font-bold tabular-nums text-amber-600 dark:text-amber-400">
                        {isForfeited
                          ? t("chainRoundForfeited")
                          : round.prizeAmount != null
                            ? formatMoney(round.prizeAmount)
                            : ""}
                      </span>
                    </div>
                    {round.winners.length > 0 ? (
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        {round.winners
                          .map(
                            (w) =>
                              `#${w.cartelaNumber}${w.isMine ? ` (${t("youLabel")})` : ""}`,
                          )
                          .join(", ")}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Verified Round Winners (tappable to inspect 5x5 winning board) */}
        {winners.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Award className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              <span>{t("historyVerifiedWinners", { count: winners.length })}</span>
            </div>
            <div className="space-y-1.5">
              {winners.map((w) => {
                const hasBoard = Boolean(w.b && w.i && w.n && w.g && w.o);
                return (
                  <button
                    key={w.gameCartelaId}
                    type="button"
                    disabled={!hasBoard}
                    onClick={() => hasBoard && setInspectedWinner(w)}
                    className="flex w-full items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-xs transition hover:border-amber-500/60 disabled:cursor-default"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-foreground tabular-nums">
                        {t("cartelaNumberLabel", { number: w.cartelaNumber })}{" "}
                        {w.isMine
                          ? `(${t("youLabel")})`
                          : w.phoneNumber
                            ? `· ${w.phoneNumber}`
                            : ""}
                      </p>
                      {w.completedPatterns && w.completedPatterns.length > 0 && (
                        <p className="truncate text-[10px] text-amber-600 dark:text-amber-300">
                          {w.completedPatterns
                            .map((p) =>
                              p.key ? getLocalizedRuleName(p.key, locale, p.name) : p.name || p.key,
                            )
                            .join(", ")}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 pl-2 font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{formatMoney(w.amount) ?? `${w.amount} ${CURRENCY}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Inspected Winner Board Viewer */}
        {inspectedWinner ? (
          <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-amber-600 dark:text-amber-300">
                {t("historyInspectWinnerBoard", { number: inspectedWinner.cartelaNumber })}
              </span>
              <button
                type="button"
                onClick={() => setInspectedWinner(null)}
                className="text-[10px] font-bold text-muted-foreground underline"
              >
                {t("close")}
              </button>
            </div>
            <MiniBoardGrid
              cartela={{
                id: inspectedWinner.gameCartelaId,
                cartelaId: inspectedWinner.cartelaId,
                cartelaNumber: inspectedWinner.cartelaNumber,
                isWinner: true,
                status: "WINNER",
                b: inspectedWinner.b,
                i: inspectedWinner.i,
                n: inspectedWinner.n,
                g: inspectedWinner.g,
                o: inspectedWinner.o,
              }}
              calledSet={calledSet}
              winningCellIndices={
                new Set(
                  (inspectedWinner.completedPatterns ?? []).flatMap(
                    (p) => p.cellIndexes ?? p.cellIndices ?? [],
                  ),
                )
              }
              winningBallCellIndex={inspectedWinner.winningBallCellIndex}
            />
          </div>
        ) : null}

        {/* My Cartelas */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
            <span>{t("historyMyCartelas", { count: entry.myCartelas.length })}</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {entry.myCartelas.map((c) => {
              const winMatch = winners.find((w) => w.cartelaNumber === c.cartelaNumber);
              const winIndices = new Set<number>(
                (winMatch?.completedPatterns ?? []).flatMap(
                  (p) => p.cellIndexes ?? p.cellIndices ?? [],
                ),
              );
              return (
                <MiniBoardGrid
                  key={c.id}
                  cartela={{
                    ...c,
                    b: c.b ?? winMatch?.b,
                    i: c.i ?? winMatch?.i,
                    n: c.n ?? winMatch?.n,
                    g: c.g ?? winMatch?.g,
                    o: c.o ?? winMatch?.o,
                  }}
                  calledSet={calledSet}
                  winningCellIndices={winIndices.size > 0 ? winIndices : undefined}
                  winningBallCellIndex={winMatch?.winningBallCellIndex}
                />
              );
            })}
          </div>
        </div>

        {/* Called Balls Trail */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            <Hash className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
            <span>{t("historyCalledBallsTitle")}</span>
          </div>

          {isLoading ? (
            <div className="h-14 animate-pulse rounded-2xl bg-surface-raised" />
          ) : (replay?.calledNumbers?.length ?? 0) === 0 ? (
            <p className="text-[11px] text-muted-foreground">{t("historyNoCalledBalls")}</p>
          ) : (
            <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto rounded-2xl border border-border bg-surface-raised p-2.5">
              {replay!.calledNumbers.map((ball, idx) => {
                const isWinningBall = winningBallNum !== null && ball.number === winningBallNum;
                return (
                  <span
                    key={`${ball.number}-${idx}`}
                    className={cn(
                      "inline-flex items-center rounded-lg border px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                      isWinningBall
                        ? "border-amber-400 bg-amber-500 text-slate-950 font-black"
                        : "border-border bg-card text-foreground",
                    )}
                  >
                    {ball.letter}-{ball.number}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-purple-700 py-3 text-xs font-black text-white shadow-md transition hover:opacity-90 dark:bg-amber-500 dark:text-slate-950"
        >
          {t("historyCloseReplay")}
        </button>
      </div>
    </div>
  );
}
