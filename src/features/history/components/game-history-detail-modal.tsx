"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, CheckCircle2, Hash, Layers, X } from "lucide-react";
import { useChainRoundWinnersQuery } from "@/features/games/games.queries";
import {
  historyApi,
  type AttendedGameEntry,
  type HistoryCartelaBoard,
} from "../history.api";
import { CURRENCY } from "@/lib/utils/money.util";

interface GameHistoryDetailModalProps {
  entry: AttendedGameEntry | null;
  onClose: () => void;
}

function MiniBoardGrid({
  cartela,
  calledSet,
  winningCellIndices,
}: {
  cartela: HistoryCartelaBoard;
  calledSet: Set<number>;
  winningCellIndices?: Set<number>;
}) {
  const cols = [
    cartela.b ?? [],
    cartela.i ?? [],
    cartela.n ?? [],
    cartela.g ?? [],
    cartela.o ?? [],
  ];
  const hasGrid = cols.every((c) => c.length === 5);

  if (!hasGrid) {
    return (
      <div className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-xs font-black text-foreground">
        Card #{cartela.cartelaNumber} {cartela.isWinner ? "🏆 WINNER" : ""}
      </div>
    );
  }

  const headers = ["B", "I", "N", "G", "O"];

  return (
    <div
      className={`rounded-2xl border p-2.5 ${
        cartela.isWinner
          ? "border-amber-400/60 bg-amber-500/10"
          : "border-border bg-surface-raised"
      }`}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-black text-foreground tabular-nums">
          Cartela #{cartela.cartelaNumber}
        </span>
        {cartela.isWinner && (
          <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-black uppercase text-slate-950">
            Winner
          </span>
        )}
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

            return (
              <div
                key={`${row}-${col}`}
                className={`flex h-6 items-center justify-center rounded text-[10px] font-bold tabular-nums ${
                  isWinningCell
                    ? "bg-amber-500 text-slate-950 font-black ring-1 ring-amber-300"
                    : isCalled
                      ? "bg-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                      : "bg-card text-muted-foreground"
                }`}
              >
                {isFree ? "★" : (value ?? "—")}
              </div>
            );
          }),
        )}
      </div>
    </div>
  );
}

export function GameHistoryDetailModal({ entry, onClose }: GameHistoryDetailModalProps) {
  const { data: replay, isLoading } = useQuery({
    queryKey: ["history", "replay", entry?.id],
    queryFn: () => historyApi.getSessionReplay(entry!.id),
    enabled: Boolean(entry?.id),
    staleTime: 5 * 60_000,
  });
  const { data: chainRounds } = useChainRoundWinnersQuery(
    entry?.id,
    Boolean(entry?.id && entry.category === "CHAIN_GAME"),
  );

  if (!entry) return null;

  const calledSet = new Set<number>(
    (replay?.calledNumbers ?? []).map((item) => Number(item.number)),
  );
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
        {winners.length > 0 && (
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
                    {w.completedPatterns && w.completedPatterns.length > 0 && (
                      <p className="truncate text-[10px] text-amber-600 dark:text-amber-300">
                        {w.completedPatterns.map((p) => p.name || p.key).join(", ")}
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
        {chainRounds && chainRounds.rounds.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-muted-foreground">
              <Layers className="h-3.5 w-3.5 text-purple-500" />
              <span>Chain Rounds ({chainRounds.rounds.length})</span>
            </div>
            <div className="space-y-1.5">
              {chainRounds.rounds.map((r) => (
                <div
                  key={r.roundIndex}
                  className="rounded-xl border border-border bg-surface-raised px-3 py-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-black">
                    <span>
                      R{r.roundIndex} {r.gameRuleName ? `· ${r.gameRuleName}` : ""}
                    </span>
                    <span className="text-amber-500 tabular-nums">
                      {r.prizeAmount.toLocaleString()} {CURRENCY}
                    </span>
                  </div>
                  {r.winnerResults.length > 0 ? (
                    r.winnerResults.map((w) => (
                      <p key={w.gameCartelaId} className="text-[11px] text-muted-foreground tabular-nums">
                        🏆 #{w.cartelaNumber} {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""} —{" "}
                        {w.amount.toLocaleString()} {CURRENCY}
                      </p>
                    ))
                  ) : (
                    <p className="text-[11px] text-muted-foreground">{r.outcome ?? r.status}</p>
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
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {entry.myCartelas.map((c) => {
              const winMatch = winners.find((w) => w.cartelaNumber === c.cartelaNumber);
              const winIndices = new Set<number>(
                (winMatch?.completedPatterns ?? []).flatMap((p) => p.cellIndices ?? []),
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
                />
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
    </div>
  );
}
