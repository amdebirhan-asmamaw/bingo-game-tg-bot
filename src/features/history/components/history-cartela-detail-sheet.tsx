"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Award } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { cartelasApi } from "@/features/cartelas/cartelas.api";
import { columnsToMatrix } from "@/features/cartelas/cartelas.mappers";
import { InlineCallerBoard } from "@/features/games/components/inline-caller-board";
import { BingoBall } from "@/features/games/components/ui/bingo-ball";
import type { SessionWinnerResult } from "@/features/games/games.types";
import { buildCartelaPatternOverlay } from "@/features/games/patterns/cartela-pattern-overlay";
import { CartelaPatternOverlaySvg } from "@/features/games/patterns/components/cartela-pattern-overlay-svg";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { resolveWinnerPatternCells } from "@/features/games/winner-pattern-cells";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS, letterForBall } from "@/lib/theme/bingo-colors";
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
  sessionId?: string;
  cartela: HistoryCartelaBoard;
  wins: HistoryCartelaWin[];
  /** When opened from a specific chain round row, select that round's win tab initially. */
  initialRoundIndex?: number | null;
  calledBalls: SessionCalledBall[];
  /** Rule of the game (non-chain), used to name the pattern. */
  fallbackRuleKey?: string | null;
  onClose: () => void;
}

function hasPlayableNumbers(matrix: number[][] | null | undefined): matrix is number[][] {
  if (!Array.isArray(matrix) || matrix.length !== 5) return false;
  let positives = 0;
  for (const col of matrix) {
    if (!Array.isArray(col) || col.length !== 5) return false;
    for (const v of col) if (typeof v === "number" && v > 0) positives += 1;
  }
  return positives >= 24;
}

export function resolveHistoryCartelaMatrix(
  cartela: HistoryCartelaBoard,
  winMatrix?: number[][] | null,
): number[][] | null {
  if (hasPlayableNumbers(winMatrix)) return winMatrix;
  if (hasPlayableNumbers(cartela.matrix)) return cartela.matrix;
  const cols = [cartela.b, cartela.i, cartela.n, cartela.g, cartela.o];
  if (cols.every((c) => Array.isArray(c) && c.length === 5)) {
    const parsed = columnsToMatrix(cartela);
    if (hasPlayableNumbers(parsed)) return parsed;
  }
  return null;
}

const ballOrder = (b: SessionCalledBall) => b.order ?? b.callOrder;

/**
 * How a history cartela played (mobile `history_cartela_detail_dialog`): its 5×5 board
 * with called numbers marked, the made winning pattern in green + red vector lines, the
 * winning ball in gold, blocked-claim details when applicable, and the called numbers up
 * to that moment.
 */
export function HistoryCartelaDetailSheet({
  sessionId,
  cartela,
  wins,
  initialRoundIndex,
  calledBalls,
  fallbackRuleKey,
  onClose,
}: HistoryCartelaDetailSheetProps) {
  const t = useTranslations();
  const locale = useLocale();
  const initialIdx =
    initialRoundIndex != null ? Math.max(0, wins.findIndex((w) => w.roundIndex === initialRoundIndex)) : 0;
  const [winIdx, setWinIdx] = useState(initialIdx);
  const win = wins[Math.min(winIdx, wins.length - 1)] ?? null;

  const localMatrix = useMemo(
    () => resolveHistoryCartelaMatrix(cartela, win?.result.matrix),
    [cartela, win?.result.matrix],
  );

  const { data: fetchedBoard, isLoading: isBoardLoading } = useQuery({
    queryKey: ["history", "cartela-board", cartela.cartelaId, sessionId],
    queryFn: () => cartelasApi.getBoard(cartela.cartelaId, sessionId),
    enabled: localMatrix == null && Boolean(cartela.cartelaId),
    staleTime: 10 * 60_000,
  });

  const matrix = localMatrix ?? (hasPlayableNumbers(fetchedBoard?.matrix) ? fetchedBoard.matrix : null);

  const orderedBalls = useMemo(
    () =>
      [...calledBalls]
        .map((b) => ({
          number: Number(b.number),
          letter: b.letter || letterForBall(Number(b.number)),
          order: ballOrder(b),
        }))
        .sort((a, b) => a.order - b.order),
    [calledBalls],
  );

  // A winner is shown at the moment it won; non-winners with every called ball.
  const winningNumber = win?.result.lastCalledNumber?.number ?? null;
  const cutoffOrder =
    winningNumber != null ? orderedBalls.find((b) => b.number === winningNumber)?.order : undefined;

  const visibleBalls = useMemo(
    () => orderedBalls.filter((b) => cutoffOrder == null || b.order <= cutoffOrder),
    [orderedBalls, cutoffOrder],
  );
  const calledSet = useMemo(
    () => new Set(visibleBalls.map((b) => b.number)),
    [visibleBalls],
  );

  const ruleKey = win?.ruleKey ?? fallbackRuleKey ?? null;
  const effectiveWinResult = useMemo(
    () => (win && matrix ? { ...win.result, matrix } : win?.result ?? null),
    [win, matrix],
  );
  const patternList = useMemo(
    () =>
      effectiveWinResult
        ? resolveWinnerPatternCells(effectiveWinResult, { ruleKey, calledBalls: orderedBalls })
        : [],
    [effectiveWinResult, ruleKey, orderedBalls],
  );
  const patternCells = useMemo(() => new Set(patternList), [patternList]);
  const patternOverlay = useMemo(
    () =>
      win ? buildCartelaPatternOverlay(win.result.completedPatterns, patternList) : null,
    [win, patternList],
  );

  const cells = matrix ? flattenCartelaMatrix(matrix) : null;
  const ruleName = ruleKey ? getLocalizedRuleName(ruleKey, locale, win?.ruleName) : win?.ruleName;

  const isBlocked = cartela.status === "BLOCKED" && !win;
  const statusSubtitle = win
    ? (ruleName ?? t("arena.winner"))
    : isBlocked
      ? t("arena.blocked")
      : t("historyDetail.registered");

  const activeBlockedBall = cartela.activeNumberWhenBlocked;
  const latestVisibleNumber = visibleBalls[visibleBalls.length - 1]?.number ?? null;

  return (
    <BottomSheet
      open
      onClose={onClose}
      title={`Cartela #${cartela.cartelaNumber}`}
      subtitle={statusSubtitle}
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
                  idx === winIdx
                    ? "border-amber-500 bg-amber-500/20 text-foreground"
                    : "border-border bg-surface-raised text-muted-foreground",
                )}
              >
                {w.roundIndex != null ? `R${w.roundIndex}` : t("historyDetail.winLabel")}
              </button>
            ))}
          </div>
        )}

        {isBlocked && (cartela.blockReason || activeBlockedBall) && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 space-y-1">
            {cartela.blockReason && (
              <p className="flex items-start gap-1.5 font-semibold">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{cartela.blockReason}</span>
              </p>
            )}
            {activeBlockedBall && (
              <p className="font-black tabular-nums text-rose-600 dark:text-rose-300">
                {t("historyDetail.activeBall", {
                  ball: `${activeBlockedBall.letter}-${activeBlockedBall.number}`,
                })}
              </p>
            )}
          </div>
        )}

        {win && (
          <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="flex items-center gap-1 font-black text-foreground">
              <Award className="h-3.5 w-3.5 text-amber-500" />
              {win.roundIndex != null
                ? t("historyDetail.roundWinner", { round: win.roundIndex })
                : t("arena.winner")}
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
            <div className="relative">
              <div className="grid grid-cols-5 gap-[3px]">
                {cells.map((num, idx) => {
                  const isFree = idx === FREE_CELL_INDEX;
                  const isBall =
                    win != null &&
                    ((win.result.winningBallCellIndex != null && win.result.winningBallCellIndex === idx) ||
                      (num != null && num === winningNumber));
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
                            ? "bg-emerald-600 font-black text-white"
                            : isFree
                              ? "bg-[#16A34A] font-black text-white"
                              : isCalled
                                ? win != null
                                  ? "bg-emerald-600/75 font-black text-white"
                                  : "bg-[#16A34A] font-black text-white"
                                : "border border-border bg-surface-raised text-foreground",
                      )}
                    >
                      {isFree ? <span className="text-[8px] font-black">{t("arena.free")}</span> : num}
                    </div>
                  );
                })}
              </div>
              {patternOverlay && <CartelaPatternOverlaySvg overlay={patternOverlay} />}
            </div>
          </div>
        ) : isBoardLoading ? (
          <div className="mx-auto flex h-44 w-full max-w-[240px] items-center justify-center rounded-2xl border border-border bg-surface-raised text-xs text-muted-foreground">
            {t("historyDetail.loadingBoard")}
          </div>
        ) : (
          <p className="text-center text-xs text-muted-foreground">#{cartela.cartelaNumber}</p>
        )}

        {winningNumber != null && (
          <p className="text-center text-[11px] text-muted-foreground">
            {t("historyDetail.winningBall")}:{" "}
            <strong className="text-foreground">
              {win?.result.lastCalledNumber?.letter ?? letterForBall(winningNumber)}-{winningNumber}
            </strong>
          </p>
        )}

        {visibleBalls.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto rounded-xl border border-border bg-surface-raised px-2.5 py-2 [scrollbar-width:none]">
            {[...visibleBalls].reverse().map((b) => (
              <BingoBall
                key={`${b.order}-${b.number}`}
                number={b.number}
                letter={b.letter}
                size="sm"
                highlight={b.number === (winningNumber ?? latestVisibleNumber)}
              />
            ))}
          </div>
        )}

        <div className="rounded-xl border border-border bg-surface-raised p-2">
          <p className="mb-1 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            {t("historyDetail.calledNumbersCount", { count: calledSet.size })}
          </p>
          <InlineCallerBoard calledNumbersSet={calledSet} lastCalledNumber={winningNumber} />
        </div>
      </div>
    </BottomSheet>
  );
}
