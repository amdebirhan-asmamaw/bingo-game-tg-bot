"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Eye, Hash, Layers, X } from "lucide-react";
import { useLocale } from "next-intl";
import {
  useChainRoundsQuery,
  useChainRoundWinnersQuery,
  useWinnerResultsQuery,
} from "@/features/games/games.queries";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { cn } from "@/lib/utils";
import {
  historyApi,
  type AttendedGameEntry,
  type HistoryCartelaBoard,
} from "../history.api";
import { CURRENCY } from "@/lib/utils/money.util";
import { HistoryCartelaDetailSheet, type HistoryCartelaWin } from "./history-cartela-detail-sheet";

interface GameHistoryDetailModalProps {
  entry: AttendedGameEntry | null;
  onClose: () => void;
}

/** Readable name for a backend pattern template key (e.g. `SQUARE_2X2_R1C4` → "Square 2×2"). */
function patternLabel(key: string): string {
  const base = key
    .replace(/_R\d+C\d+$/i, "")
    .replace(/_\d+$/, "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/(\d)x(\d)/g, "$1×$2");
  return base.charAt(0).toUpperCase() + base.slice(1);
}

export function GameHistoryDetailModal({ entry, onClose }: GameHistoryDetailModalProps) {
  const { data: replay, isLoading } = useQuery({
    queryKey: ["history", "replay", entry?.id],
    queryFn: () => historyApi.getSessionReplay(entry!.id),
    enabled: Boolean(entry?.id),
    staleTime: 5 * 60_000,
  });
  const locale = useLocale();
  const isChain = entry?.category === "CHAIN_GAME";
  const { data: chainRounds } = useChainRoundWinnersQuery(entry?.id, Boolean(entry?.id && isChain));
  // `round-winners` carries no rule; the chain plan names each round's pattern.
  const { data: chainPlan } = useChainRoundsQuery(entry?.id, Boolean(entry?.id && isChain));
  // Dialog-ready winners (matrix, pattern cells, winning ball) for single-round games.
  const { data: gameWinners } = useWinnerResultsQuery(entry?.id, Boolean(entry?.id && !isChain));
  const [detailCartela, setDetailCartela] = useState<HistoryCartelaBoard | null>(null);

  const rounds = useMemo(
    () =>
      (chainRounds?.rounds ?? []).map((round) => {
        const plan = chainPlan?.find((r) => r.roundIndex === round.roundIndex);
        return {
          ...round,
          gameRuleKey: round.gameRuleKey ?? plan?.gameRule?.key ?? plan?.gameRuleKey ?? null,
          gameRuleName: round.gameRuleName ?? plan?.gameRule?.name ?? plan?.gameRuleName ?? null,
        };
      }),
    [chainRounds, chainPlan],
  );

  /** Every win of each cartela number, across all chain rounds. */
  const winsByNumber = useMemo(() => {
    const map = new Map<number, HistoryCartelaWin[]>();
    const add = (win: HistoryCartelaWin) => {
      const list = map.get(win.result.cartelaNumber) ?? [];
      list.push(win);
      map.set(win.result.cartelaNumber, list);
    };
    if (isChain) {
      rounds.forEach((round) =>
        round.winnerResults.forEach((result) =>
          add({ roundIndex: round.roundIndex, ruleKey: round.gameRuleKey, ruleName: round.gameRuleName, result }),
        ),
      );
    } else {
      (gameWinners ?? []).forEach((result) =>
        add({ roundIndex: null, ruleKey: null, ruleName: entry?.gameRuleName ?? null, result }),
      );
    }
    return map;
  }, [isChain, rounds, gameWinners, entry?.gameRuleName]);

  if (!entry) return null;

  const winners = replay?.winnerResults ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="max-h-[88vh] w-full max-w-sm overflow-y-auto rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-black text-foreground">
              {entry.slotName} · #{entry.playCode}
            </h3>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              {new Date(entry.finishedAt).toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-border bg-surface-raised p-1.5 text-muted-foreground hover:text-foreground"
            aria-label="Close details"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-border bg-surface-raised p-3 text-center">
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              Prize Pool
            </span>
            <p className="mt-0.5 text-xs font-black text-amber-500 tabular-nums">
              {entry.prizeAmount.toLocaleString()} {CURRENCY}
            </p>
          </div>
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              Entry Fee
            </span>
            <p className="mt-0.5 text-xs font-black text-foreground tabular-nums">
              {entry.entryFee.toLocaleString()} {CURRENCY}
            </p>
          </div>
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              Balls Drawn
            </span>
            <p className="mt-0.5 text-xs font-black text-foreground tabular-nums">
              {replay?.calledNumbers?.length ?? entry.calledNumbersCount} / 75
            </p>
          </div>
        </div>

        {/* Verified Round Winners */}
        {!isChain && winners.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              <span>Verified Winners ({winners.length})</span>
            </div>
            <div className="space-y-1.5">
              {winners.map((w) => (
                <div
                  key={w.gameCartelaId}
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-black text-foreground tabular-nums">
                      Card #{w.cartelaNumber}{" "}
                      {w.owner === "ME" ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""}
                    </p>
                    {(entry.gameRuleName || (w.completedPatterns?.length ?? 0) > 0) && (
                      <p className="truncate text-[10px] text-amber-600 dark:text-amber-300">
                        {entry.gameRuleName ??
                          [
                            ...new Set(
                              (w.completedPatterns ?? []).map((p) => patternLabel(p.name || p.key || "")),
                            ),
                          ].join(", ")}
                      </p>
                    )}
                  </div>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    +{Number(w.amount).toLocaleString()} {CURRENCY}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Chain Game Multi-Round Breakdown */}
        {rounds.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-purple-500" />
              <span>Chain Rounds ({rounds.length})</span>
            </div>
            <div className="space-y-1.5">
              {rounds.map((r) => (
                <div
                  key={r.roundIndex}
                  className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-black">
                    <span className="min-w-0 truncate">
                      R{r.roundIndex}
                      {r.gameRuleKey || r.gameRuleName
                        ? ` · ${getLocalizedRuleName(r.gameRuleKey, locale, r.gameRuleName ?? undefined)}`
                        : ""}
                    </span>
                    <span className="text-amber-500 tabular-nums">
                      {r.prizeAmount.toLocaleString()} {CURRENCY}
                    </span>
                  </div>
                  {r.winnerResults.length > 0 ? (
                    r.winnerResults.map((w) => {
                      const mine = entry.myCartelas.find((c) => c.cartelaNumber === w.cartelaNumber);
                      return (
                        <button
                          key={w.gameCartelaId}
                          type="button"
                          onClick={() =>
                            setDetailCartela(
                              mine ?? {
                                id: w.gameCartelaId,
                                cartelaId: w.cartelaId,
                                cartelaNumber: w.cartelaNumber,
                                isWinner: true,
                                status: "WINNER",
                              },
                            )
                          }
                          className="flex w-full items-center justify-between gap-2 text-left text-[11px] text-muted-foreground tabular-nums"
                        >
                          <span className="truncate">
                            🏆 #{w.cartelaNumber} {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""} —{" "}
                            {w.amount.toLocaleString()} {CURRENCY}
                          </span>
                          <Eye className="h-3 w-3 shrink-0" />
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      {r.status === "FORFEITED" || r.outcome === "FORFEITED" ? "Forfeited" : "No winner"}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* My Cartelas */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <span>My Cartelas ({entry.myCartelas.length})</span>
          </div>
          <p className="text-[10px] text-muted-foreground">Tap a cartela to see its board and how it played.</p>
          <div className="flex max-h-48 flex-wrap content-start gap-1.5 overflow-y-auto">
            {[...entry.myCartelas]
              .sort((a, b) => a.cartelaNumber - b.cartelaNumber)
              .map((c) => {
                const won = (winsByNumber.get(c.cartelaNumber)?.length ?? 0) > 0 || c.isWinner;
                const blocked = c.status === "BLOCKED";
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDetailCartela(c)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-black tabular-nums active:scale-95",
                      won
                        ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        : blocked
                          ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                          : "border-border bg-surface-raised text-foreground",
                    )}
                  >
                    {won && <Award className="h-3 w-3" />}#{c.cartelaNumber}
                  </button>
                );
              })}
          </div>
        </div>

        {/* Called Balls Trail */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            <Hash className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <span>Called Balls Replay</span>
          </div>

          {isLoading ? (
            <div className="h-14 animate-pulse rounded-2xl bg-surface-raised" />
          ) : (replay?.calledNumbers?.length ?? 0) === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              No called numbers recorded for this session.
            </p>
          ) : (
            <div className="flex max-h-28 flex-wrap gap-1 overflow-y-auto rounded-2xl border border-border bg-surface-raised p-2.5">
              {replay!.calledNumbers.map((ball, idx) => (
                <span
                  key={`${ball.number}-${idx}`}
                  className="inline-flex items-center rounded-lg border border-border bg-card px-1.5 py-0.5 text-[10px] font-bold text-foreground tabular-nums"
                >
                  {ball.letter}-{ball.number}
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-purple-700 py-3 text-xs font-black text-white shadow-md transition hover:opacity-90 dark:bg-amber-500 dark:text-slate-950"
        >
          Close Replay
        </button>
      </div>

      {detailCartela && (
        <HistoryCartelaDetailSheet
          cartela={detailCartela}
          wins={winsByNumber.get(detailCartela.cartelaNumber) ?? []}
          calledBalls={replay?.calledNumbers ?? []}
          onClose={() => setDetailCartela(null)}
        />
      )}
    </div>
  );
}
