import type { ReactNode } from "react";
import { FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";

/** How a display-only board paints one cell. */
export type BoardCellState =
  /** Not called / not part of anything. */
  | "plain"
  /** Called (or marked) but not part of the winning pattern. */
  | "called"
  /** Part of the completed / winning pattern. */
  | "pattern"
  /** The winning ball. */
  | "ball"
  /** The FREE center cell. */
  | "free"
  /** Highlighted cell of a rule preview (no numbers). */
  | "hit";

export type BoardSize = "xs" | "sm" | "md";

const HEADER_SIZE: Record<BoardSize, string> = {
  xs: "h-3 text-[7px] rounded-[3px]",
  sm: "h-4 text-[9px] rounded",
  md: "h-5 text-[11px] rounded",
};

const GAP: Record<BoardSize, string> = {
  xs: "gap-0.5",
  sm: "gap-[2px]",
  md: "gap-[3px]",
};

const CELL_SIZE: Record<BoardSize, string> = {
  xs: "h-3 w-3 rounded-[3px] text-[7px] font-black",
  sm: "aspect-square rounded-[4px] text-[8px] font-black",
  md: "aspect-square rounded-md text-[11px] font-bold tabular-nums",
};

// Previews (xs/sm) carry no numbers, so FREE is shown solid; numbered boards keep it soft.
function cellClass(state: BoardCellState, size: BoardSize): string {
  switch (state) {
    case "ball":
      return "border border-amber-600 bg-[#F5C542] font-black text-[#2B0A57]";
    case "pattern":
      return "bg-emerald-600 text-white";
    case "hit":
      return "bg-amber-400 text-slate-950";
    case "free":
      return size === "md" ? "bg-emerald-600/30 text-emerald-800 dark:text-emerald-200" : "bg-emerald-600 text-white";
    case "called":
      return "bg-emerald-500/20 text-emerald-800 dark:text-emerald-200";
    default:
      return size === "xs" ? "bg-surface-muted" : "border border-border bg-surface-raised text-muted-foreground";
  }
}

/** The colored B-I-N-G-O letter strip shared by every board. */
export function BingoHeaderRow({
  size = "md",
  className,
  letterClassName,
}: {
  size?: BoardSize | "lg";
  className?: string;
  letterClassName?: string;
}) {
  const sizeClass = size === "lg" ? "h-6 text-xs rounded-[5px]" : HEADER_SIZE[size];
  return (
    <div className={cn("grid grid-cols-5", size === "lg" ? "gap-[3px]" : GAP[size], className)}>
      {BINGO_LETTERS.map((letter) => (
        <div
          key={letter}
          className={cn("flex items-center justify-center font-black leading-none", sizeClass, letterClassName)}
          style={{ color: BINGO_COLUMN_COLORS[letter], backgroundColor: `${BINGO_COLUMN_COLORS[letter]}29` }}
        >
          {letter}
        </div>
      ))}
    </div>
  );
}

interface BingoBoardProps {
  /** 25 flattened cells (row × 5 + col); null where there's no number (FREE, previews). */
  cells: readonly (number | null)[];
  /** Paint state of a cell. */
  stateOf: (index: number, value: number | null) => BoardCellState;
  size?: BoardSize;
  showHeader?: boolean;
  /** Text in the FREE cell (defaults to ★). */
  freeLabel?: string;
  /** Drawn over the cells (e.g. the winning-pattern SVG), same box as the grid. */
  overlay?: ReactNode;
  className?: string;
}

const EMPTY_CELLS: readonly null[] = Array.from({ length: 25 }, () => null);

/**
 * Display-only 5×5 bingo board: winning cards, history boards, rule previews. (The
 * interactive live card is `CartelaCard`, which shares `BingoHeaderRow`.)
 */
export function BingoBoard({
  cells = EMPTY_CELLS,
  stateOf,
  size = "md",
  showHeader = true,
  freeLabel,
  overlay,
  className,
}: BingoBoardProps) {
  return (
    <div className={className}>
      {showHeader && <BingoHeaderRow size={size} className="mb-1" />}
      <div className="relative">
      <div className={cn("grid grid-cols-5", GAP[size])}>
        {Array.from({ length: 25 }, (_, idx) => {
          const value = cells[idx] ?? null;
          const isFree = idx === FREE_CELL_INDEX;
          const state = stateOf(idx, value);
          return (
            <div
              key={idx}
              className={cn("flex items-center justify-center", CELL_SIZE[size], cellClass(state, size))}
            >
              {isFree ? (
                <span className={size === "md" ? "text-[8px] font-black" : undefined}>{freeLabel ?? "★"}</span>
              ) : (
                (value ?? "")
              )}
            </div>
          );
        })}
      </div>
      {overlay}
      </div>
    </div>
  );
}

/** Cells for rule previews (no numbers). */
export { EMPTY_CELLS as PREVIEW_CELLS };
