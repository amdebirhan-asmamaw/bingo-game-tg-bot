"use client";

import { memo, useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { useSelectedDabber } from "@/lib/theme/use-selected-dabber";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "../cartela-evaluator";
import type { CartelaStatus } from "../cartelas.types";

const EMPTY: ReadonlySet<number> = new Set();

interface CartelaCardProps {
  cartelaNumber: number;
  /** 5 columns × 5 rows. */
  matrix: number[][];
  markedIndices: ReadonlySet<number>;
  calledNumbersSet?: ReadonlySet<number>;
  onToggleMark?: (cellIndex: number) => void;
  isInteractive?: boolean;
  /** Cells of the completed pattern for the active rule (from `evaluateCartelaRule`). */
  patternCells?: ReadonlySet<number>;
  /** Cells that would complete the pattern (one away). */
  oneAwayCells?: ReadonlySet<number>;
  isReady?: boolean;
  isOneAway?: boolean;
  status?: CartelaStatus;
  /** The latest called ball, highlighted when on this card. */
  lastCalledNumber?: number | null;
  /** Right side of the header, e.g. the BINGO claim pill. */
  headerAction?: ReactNode;
  /** Content under the grid, e.g. the block reason. */
  footer?: ReactNode;
}

type CellVisual = "free" | "pattern" | "oneAway" | "last" | "marked" | "called" | "plain";

function cellVisual(
  index: number,
  num: number | null,
  props: {
    marked: ReadonlySet<number>;
    called: ReadonlySet<number>;
    pattern: ReadonlySet<number>;
    oneAway: ReadonlySet<number>;
    last: number | null | undefined;
  },
): CellVisual {
  if (index === FREE_CELL_INDEX) return "free";
  if (props.pattern.has(index)) return "pattern";
  if (props.oneAway.has(index)) return "oneAway";
  const isMarked = props.marked.has(index);
  if (isMarked && num !== null && num === props.last) return "last";
  if (isMarked) return "marked";
  if (num !== null && props.called.has(num)) return "called";
  return "plain";
}

const CELL_CLASS: Record<Exclude<CellVisual, "marked">, string> = {
  free: "bg-emerald-600 text-white",
  pattern: "bg-amber-400 text-slate-950 ring-2 ring-white/80 shadow-md shadow-amber-400/40",
  oneAway: "bg-rose-500/15 text-rose-600 ring-2 ring-rose-500 animate-pulse dark:text-rose-300",
  last: "bg-amber-400 text-slate-950 ring-2 ring-amber-600",
  called: "bg-surface-raised text-foreground ring-2 ring-amber-400/80",
  plain: "bg-surface-raised text-foreground border border-border",
};

/**
 * One 5×5 cartela. Pure presentation: marking, pattern and claim state are
 * computed by the caller (`useArenaMarks`, the claim store) and passed in.
 * Memoised — pass stable sets / callbacks to skip re-renders.
 */
export const CartelaCard = memo(function CartelaCard({
  cartelaNumber,
  matrix,
  markedIndices,
  calledNumbersSet = EMPTY,
  onToggleMark,
  isInteractive = true,
  patternCells = EMPTY,
  oneAwayCells = EMPTY,
  isReady = false,
  isOneAway = false,
  status = "REGISTERED",
  lastCalledNumber,
  headerAction,
  footer,
}: CartelaCardProps) {
  const t = useTranslations("arena");
  const dabber = useSelectedDabber();
  const cells = useMemo(() => flattenCartelaMatrix(matrix), [matrix]);
  const isBlocked = status === "BLOCKED";
  const isWinner = status === "WINNER";
  const interactive = isInteractive && !isBlocked && !isWinner && Boolean(onToggleMark);

  return (
    <div
      className={cn(
        "relative w-full max-w-[360px] rounded-2xl border-2 bg-card p-2.5 shadow-md transition-colors duration-200",
        isWinner
          ? "border-amber-400 shadow-amber-500/30"
          : isBlocked
            ? "border-rose-500/80 opacity-90"
            : isReady
              ? "border-amber-400 ring-2 ring-amber-400/40"
              : isOneAway
                ? "border-rose-400/70"
                : "border-border",
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <span className="rounded-lg border border-border bg-surface-raised px-2 py-0.5 text-[11px] font-black tabular-nums tracking-wide text-foreground">
          #{cartelaNumber}
        </span>
        {isBlocked ? (
          <span className="rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-black uppercase text-rose-700 dark:border-rose-500/50 dark:bg-rose-500/15 dark:text-rose-300">
            {t("blocked")}
          </span>
        ) : isWinner ? (
          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
            {t("winner")}
          </span>
        ) : isOneAway && !isReady ? (
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">
            {t("oneAway")}
          </span>
        ) : null}
        <div className="ml-auto">{headerAction}</div>
      </div>

      <div className="mb-1 grid grid-cols-5 gap-[3px]">
        {BINGO_LETTERS.map((letter) => (
          <div
            key={letter}
            className="flex h-7 items-center justify-center rounded-md text-sm font-black"
            style={{ color: BINGO_COLUMN_COLORS[letter], backgroundColor: `${BINGO_COLUMN_COLORS[letter]}29` }}
          >
            {letter}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-[3px]">
        {cells.map((num, index) => {
          const visual = cellVisual(index, num, {
            marked: markedIndices,
            called: calledNumbersSet,
            pattern: patternCells,
            oneAway: oneAwayCells,
            last: lastCalledNumber,
          });
          return (
            <button
              key={index}
              type="button"
              disabled={!interactive || visual === "free"}
              onClick={() => onToggleMark?.(index)}
              aria-pressed={visual !== "plain" && visual !== "called"}
              className={cn(
                "flex aspect-square items-center justify-center rounded-[22%] text-[15px] font-bold tabular-nums transition-colors duration-200",
                interactive && visual !== "free" && "active:scale-95",
                visual === "marked" ? cn(dabber.twBg, "text-white") : CELL_CLASS[visual],
              )}
            >
              {visual === "free" ? <span className="text-[10px] font-black">{t("free")}</span> : num}
            </button>
          );
        })}
      </div>

      {footer}
    </div>
  );
});
