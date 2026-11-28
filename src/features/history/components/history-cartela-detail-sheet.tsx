"use client";

import { useMemo, useState } from "react";
import { Award } from "lucide-react";
import { useLocale } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { InlineCallerBoard } from "@/features/games/components/inline-caller-board";
import type { SessionWinnerResult } from "@/features/games/games.types";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { resolveWinnerPatternCells } from "@/features/games/winner-pattern-cells";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";
import { CURRENCY } from "@/lib/utils/money.util";
import type { HistoryCartelaBoard, SessionCalledBall } from "../history.api";

/** One win of this cartela: a round of a chain game, or the game itself. */
export interface HistoryCartelaWin {
  roundIndex: number | null;
  ruleKey: string | null;
  ruleName: string | null;
  result: SessionWinnerResult;
}

interface HistoryCartelaDetailSheetProps {
  cartela: HistoryCartelaBoard;
  wins: HistoryCartelaWin[];
  calledBalls: SessionCalledBall[];
  /** Rule of the game (non-chain), used to name the pattern. */
  fallbackRuleKey?: string | null;
  onClose: () => void;
}

function cartelaMatrix(cartela: HistoryCartelaBoard): number[][] | null {
  const cols = [cartela.b, cartela.i, cartela.n, cartela.g, cartela.o];
  if (!cols.every((c) => Array.isArray(c) && c.length === 5)) return null;
  return cols.map((c) => (c as (number | null)[]).map((v) => (typeof v === "number" ? v : 0)));
}

const ballOrder = (b: SessionCalledBall) => b.order ?? b.callOrder;

/**
 * How a history cartela played (mobile `history_cartela_detail_dialog`): its board marked
 * with the balls called up to its winning ball, the winning pattern in green, the winning
 * ball in gold, and the full 75-number caller board for the same moment.
 */
export function HistoryCartelaDetailSheet({
  cartela,
  wins,
  calledBalls,
  fallbackRuleKey,
  onClose,
}: HistoryCartelaDetailSheetProps) {
  const locale = useLocale();
  const [winIdx, setWinIdx] = useState(0);
  const win = wins[Math.min(winIdx, wins.length - 1)] ?? null;
  const matrix = win?.result.matrix ?? cartelaMatrix(cartela);

  const orderedBalls = useMemo(
    () => calledBalls.map((b) => ({ number: Number(b.number), order: ballOrder(b) })),
    [calledBalls],
  );
  // A winner is shown at the moment it won; other cards with every called ball.
  const winningNumber = win?.result.lastCalledNumber?.number ?? null;
  const cutoffOrder = winningNumber != null ? orderedBalls.find((b) => b.number === winningNumber)?.order : undefined;
  const calledSet = useMemo(
    () => new Set(orderedBalls.filter((b) => cutoffOrder == null || b.order <= cutoffOrder).map((b) => b.number)),
    [orderedBalls, cutoffOrder],
  );
  const ruleKey = win?.ruleKey ?? fallbackRuleKey ?? null;
  const patternCells = useMemo(
    () => new Set(win ? resolveWinnerPatternCells(win.result, { ruleKey, calledBalls: orderedBalls }) : []),
    [win, ruleKey, orderedBalls],
  );
  const cells = matrix ? flattenCartelaMatrix(matrix) : null;
  const ruleName = ruleKey ? getLocalizedRuleName(ruleKey, locale, win?.ruleName) : win?.ruleName;

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`Cartela #${cartela.cartelaNumber}`}
      subtitle={win ? (ruleName ?? undefined) : cartela.status}
    >
      <div className="space-y-3">
        {wins.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {wins.map((w, idx) => (
              <button
                key={`${w.roundIndex ?? "game"}-${idx}`}
                type="button"
                onClick={() => setWinIdx(idx)}
                className={cn(
                  "rounded-lg border px-2 py-1 text-[11px] font-black",
                  idx === winIdx ? "border-amber-500 bg-amber-500/20 text-foreground" : "border-border bg-surface-raised text-muted-foreground",
                )}
              >
                {w.roundIndex != null ? `R${w.roundIndex}` : "Win"}
              </button>
            ))}
          </div>
        )}

        {win && (
          <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="flex items-center gap-1 font-black text-foreground">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              {win.roundIndex != null ? `Round ${win.roundIndex} winner` : "Winner"}
            </span>
            <span className="font-black tabular-nums text-emerald-600 dark:text-emerald-400">
              +{win.result.amount.toLocaleString()} {CURRENCY}
            </span>
          </div>
        )}

        {cells ? (
          <div className="mx-auto w-full max-w-[240px]">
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
                const isBall = win != null && num != null && num === winningNumber;
                const isPattern = patternCells.has(idx);
                const isCalled = num != null && calledSet.has(num);
                return (
                  <div
                    key={idx}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-md text-[11px] font-bold tabular-nums",
                      isBall
                        ? "bg-[#F5C542] font-black text-[#2B0A57] ring-1 ring-amber-600"
                        : isPattern
                          ? "bg-emerald-600 text-white"
                          : isFree
                            ? "bg-emerald-600/30 text-emerald-800 dark:text-emerald-200"
                            : isCalled
                              ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200"
                              : "border border-border bg-surface-raised text-muted-foreground",
                    )}
                  >
                    {isFree ? "★" : num}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-center text-xs text-muted-foreground">#{cartela.cartelaNumber}</p>
        )}

        {winningNumber != null && (
          <p className="text-center text-[11px] text-muted-foreground">
            Winning ball:{" "}
            <strong className="text-foreground">
              {win?.result.lastCalledNumber?.letter}-{winningNumber}
            </strong>
          </p>
        )}

        <div className="rounded-xl border border-border bg-surface-raised p-2">
          <p className="mb-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            Called numbers ({calledSet.size} / 75)
          </p>
          <InlineCallerBoard calledNumbersSet={calledSet} lastCalledNumber={winningNumber} />
        </div>
      </div>
    </BottomSheet>
  );
}
