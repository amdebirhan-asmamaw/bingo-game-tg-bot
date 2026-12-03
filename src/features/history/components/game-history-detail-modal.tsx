"use client";

import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Eye, Hash, Layers, X } from "lucide-react";
import { useLocale } from "next-intl";
import {
  useChainRoundsQuery,
  useChainRoundWinnersQuery,
  useWinnerResultsQuery,
} from "@/features/games/games.queries";
import { CalledBallStrip } from "@/features/games/components/called-ball-strip";
import type { CalledBall } from "@/features/games/live-state-engine";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { letterForBall } from "@/lib/theme/bingo-colors";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import type { AttendedGameEntry, HistoryCartelaBoard } from "../history.api";
import { useSessionReplayQuery } from "../history.queries";
import { formatEtb } from "@/lib/utils/money.util";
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
  const { data: replay, isLoading } = useSessionReplayQuery(entry?.id);
  const locale = useLocale();
  const isChain = entry?.category === "CHAIN_GAME";
  const { data: chainRounds } = useChainRoundWinnersQuery(entry?.id, Boolean(entry?.id && isChain));
  // `round-winners` carries no rule; the chain plan names each round's pattern.
  const { data: chainPlan } = useChainRoundsQuery(entry?.id, Boolean(entry?.id && isChain));
  // Dialog-ready winners (matrix, pattern cells, winning ball) for single-round games.
  const { data: gameWinners } = useWinnerResultsQuery(entry?.id, Boolean(entry?.id && !isChain));
  const [detailSelection, setDetailSelection] = useState<{
    cartela: HistoryCartelaBoard;
    initialRoundIndex?: number | null;
  } | null>(null);

  const rounds = useMemo(
    () =>
      (chainRounds?.rounds ?? []).map((round) => {
        const plan = chainPlan?.find((r) => r.roundIndex === round.roundIndex);
        return {
          ...round,
          gameRuleKey: round.gameRuleKey ?? plan?.gameRule?.key ?? plan?.gameRuleKey ?? null,
          gameRuleName: round.gameRuleName ?? plan?.gameRule?.name ?? plan?.gameRuleName ?? null,
          winningBallLetter: round.winningBallLetter ?? plan?.winningBallLetter ?? null,
          winningBallNumber: round.winningBallNumber ?? plan?.winningBallNumber ?? null,
        };
      }),
    [chainRounds, chainPlan],
  );

  const singleRoundWinners = useMemo(
    () => (gameWinners && gameWinners.length > 0 ? gameWinners : (replay?.winnerResults ?? [])),
    [gameWinners, replay?.winnerResults],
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
          add({
            roundIndex: round.roundIndex,
            ruleKey: round.gameRuleKey,
            ruleName: round.gameRuleName,
            winningBallNumber: round.winningBallNumber ?? null,
            result,
          }),
        ),
      );
    } else {
      singleRoundWinners.forEach((result) =>
        add({
          roundIndex: null,
          ruleKey: entry?.gameRuleKey ?? null,
          ruleName: entry?.gameRuleName ?? null,
          result,
        }),
      );
    }
    return map;
  }, [isChain, rounds, singleRoundWinners, entry?.gameRuleKey, entry?.gameRuleName]);

  const replayBalls = useMemo<CalledBall[]>(
    () =>
      (replay?.calledNumbers ?? []).map((b, idx) => ({
        number: Number(b.number),
        letter: b.letter || letterForBall(Number(b.number)),
        order: b.order ?? b.callOrder ?? idx + 1,
        calledAt: b.calledAt,
      })),
    [replay?.calledNumbers],
  );
  const replayCalledSet = useMemo(
    () => new Set(replayBalls.map((b) => b.number)),
    [replayBalls],
  );

  if (!entry) return null;

  const winners = singleRoundWinners;
  const winnerNumbers = isChain
    ? [...new Set(rounds.flatMap((r) => r.winnerResults.map((w) => w.cartelaNumber)))]
    : winners.map((w) => w.cartelaNumber);
  const singleRoundRuleName = entry.gameRuleKey
    ? getLocalizedRuleName(entry.gameRuleKey, locale, entry.gameRuleName)
    : entry.gameRuleName;

  return (
    <>
      <Modal onClose={onClose} className="max-h-[88vh] max-w-sm space-y-4 overflow-y-auto p-5">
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
              {formatEtb(entry.prizeAmount)}
            </p>
          </div>
          <div>
            <span className="text-[9px] font-bold uppercase text-muted-foreground">
              Entry Fee
            </span>
            <p className="mt-0.5 text-xs font-black text-foreground tabular-nums">
              {formatEtb(entry.entryFee)}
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
              {winners.map((w) => {
                const mine = entry.myCartelas.find((c) => c.cartelaNumber === w.cartelaNumber);
                return (
                  <button
                    key={w.gameCartelaId}
                    type="button"
                    onClick={() =>
                      setDetailSelection({
                        cartela: mine ?? {
                          id: w.gameCartelaId,
                          cartelaId: w.cartelaId,
                          cartelaNumber: w.cartelaNumber,
                          isWinner: true,
                          status: "WINNER",
                          matrix: w.matrix,
                        },
                      })
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-xs transition hover:border-amber-500/60 active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-foreground tabular-nums">
                        Card #{w.cartelaNumber}{" "}
                        {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""}
                      </p>
                      {(singleRoundRuleName || (w.completedPatterns?.length ?? 0) > 0) && (
                        <p className="truncate text-[10px] text-amber-600 dark:text-amber-300">
                          {singleRoundRuleName ??
                            [
                              ...new Set(
                                (w.completedPatterns ?? []).map((p) =>
                                  patternLabel(p.name || p.key || p.type || ""),
                                ),
                              ),
                            ].join(", ")}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        +{formatEtb(w.amount)}
                      </span>
                      <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                    </div>
                  </button>
                );
              })}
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
                      {formatEtb(r.prizeAmount)}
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
                            setDetailSelection({
                              cartela: mine ?? {
                                id: w.gameCartelaId,
                                cartelaId: w.cartelaId,
                                cartelaNumber: w.cartelaNumber,
                                isWinner: true,
                                status: "WINNER",
                                matrix: w.matrix,
                              },
                              initialRoundIndex: r.roundIndex,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 text-left text-[11px] text-muted-foreground tabular-nums"
                        >
                          <span className="truncate">
                            🏆 #{w.cartelaNumber} {w.isMine ? "(You)" : w.phoneNumber ? `· ${w.phoneNumber}` : ""} —{" "}
                            {formatEtb(w.amount)}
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
                    onClick={() => setDetailSelection({ cartela: c })}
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
          ) : replayBalls.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">
              No called numbers recorded for this session.
            </p>
          ) : (
            <CalledBallStrip
              balls={replayBalls}
              calledNumbersSet={replayCalledSet}
              replayMode
              sticky={false}
              claimSummary={
                winnerNumbers.length > 0
                  ? { checkingNumbers: [], winnerNumbers, blockedNumbers: [] }
                  : undefined
              }
              onWinnerCartelaTapped={(cartelaNumber) => {
                const wins = winsByNumber.get(cartelaNumber) ?? [];
                const mine = entry.myCartelas.find((c) => c.cartelaNumber === cartelaNumber);
                const firstWin = wins[0];
                const fallbackCartela: HistoryCartelaBoard | null = firstWin
                  ? {
                      id: firstWin.result.gameCartelaId,
                      cartelaId: firstWin.result.cartelaId,
                      cartelaNumber: firstWin.result.cartelaNumber,
                      isWinner: true,
                      status: "WINNER",
                      matrix: firstWin.result.matrix,
                    }
                  : null;
                const target = mine ?? fallbackCartela;
                if (!target) return;
                setDetailSelection({
                  cartela: target,
                  initialRoundIndex: firstWin?.roundIndex ?? null,
                });
              }}
            />
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-2xl bg-purple-700 py-3 text-xs font-black text-white shadow-md transition hover:opacity-90 dark:bg-amber-500 dark:text-slate-950"
        >
          Close Replay
        </button>
      </Modal>

      {detailSelection && (
        <HistoryCartelaDetailSheet
          key={`${detailSelection.cartela.id}-${detailSelection.initialRoundIndex ?? "all"}`}
          sessionId={entry.id}
          cartela={detailSelection.cartela}
          wins={winsByNumber.get(detailSelection.cartela.cartelaNumber) ?? []}
          initialRoundIndex={detailSelection.initialRoundIndex}
          calledBalls={replay?.calledNumbers ?? []}
          fallbackRuleKey={entry.gameRuleKey}
          onClose={() => setDetailSelection(null)}
        />
      )}
    </>
  );
}
