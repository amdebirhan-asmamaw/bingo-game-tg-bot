import { memo } from "react";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";

export interface CallerBoardRow {
  letter: (typeof BINGO_LETTERS)[number];
  color: string;
  numbers: number[];
}

/** Static 5×15 B-I-N-G-O caller matrix (B 1-15 … O 61-75). */
export function buildCallerBoardRows(): CallerBoardRow[] {
  return BINGO_LETTERS.map((letter, row) => ({
    letter,
    color: BINGO_COLUMN_COLORS[letter],
    numbers: Array.from({ length: 15 }, (_, i) => row * 15 + i + 1),
  }));
}

const BOARD_ROWS = buildCallerBoardRows();

interface InlineCallerBoardProps {
  calledNumbersSet: ReadonlySet<number>;
  lastCalledNumber?: number | null;
}

/**
 * Compact 5-row × 15-column caller board rendered inline inside `CalledBallStrip`
 * (mirrors mobile `CalledNumbersStrip` expanded state — zero modal dialog).
 */
export const InlineCallerBoard = memo(function InlineCallerBoard({
  calledNumbersSet,
  lastCalledNumber,
}: InlineCallerBoardProps) {
  return (
    <div className="space-y-[3px] border-t border-border/70 pt-2" data-testid="inline-caller-board">
      {BOARD_ROWS.map((row) => (
        <div
          key={row.letter}
          className="grid grid-cols-[18px_repeat(15,minmax(0,1fr))] items-center gap-[2px]"
        >
          <span
            className="flex h-5 items-center justify-center rounded-[4px] text-[10px] font-black text-white"
            style={{ backgroundColor: row.color }}
          >
            {row.letter}
          </span>
          {row.numbers.map((n) => {
            const isCalled = calledNumbersSet.has(n);
            const isLatest = n === lastCalledNumber;
            return (
              <span
                key={n}
                className={cn(
                  "flex h-5 items-center justify-center rounded-[4px] text-[9px] font-extrabold tabular-nums leading-none transition-colors",
                  isLatest
                    ? "bg-[#F5C542] text-[#2B0A57] ring-1 ring-amber-600 font-black"
                    : isCalled
                      ? "text-white"
                      : "bg-surface-raised/80 text-muted-foreground/65",
                )}
                style={isCalled && !isLatest ? { backgroundColor: row.color } : undefined}
              >
                {n}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
});
