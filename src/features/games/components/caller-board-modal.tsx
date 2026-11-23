"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";

interface CallerBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  calledNumbersSet: ReadonlySet<number>;
  lastCalledNumber?: number | null;
}

/** Static 5×15 layout, built once (B 1-15 … O 61-75). */
const BOARD_ROWS = BINGO_LETTERS.map((letter, row) => ({
  letter,
  color: BINGO_COLUMN_COLORS[letter],
  numbers: Array.from({ length: 15 }, (_, i) => row * 15 + i + 1),
}));

export function CallerBoardModal({ isOpen, onClose, calledNumbersSet, lastCalledNumber }: CallerBoardModalProps) {
  const t = useTranslations("arena");
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t("callerBoard")}
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h3 className="text-base font-black text-foreground">{t("callerBoard")}</h3>
            <p className="text-xs tabular-nums text-muted-foreground">
              {t("calledOfTotal", { count: calledNumbersSet.size })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-2">
          {BOARD_ROWS.map((row) => (
            <div key={row.letter} className="flex items-start gap-2">
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white"
                style={{ backgroundColor: row.color }}
              >
                {row.letter}
              </div>
              <div className="grid flex-1 grid-cols-8 gap-1">
                {row.numbers.map((n) => {
                  const called = calledNumbersSet.has(n);
                  const latest = n === lastCalledNumber;
                  return (
                    <div
                      key={n}
                      className={cn(
                        "flex h-7 items-center justify-center rounded-md text-[11px] font-bold tabular-nums transition-colors duration-300",
                        latest
                          ? "bg-amber-400 text-slate-950 ring-2 ring-amber-600"
                          : called
                            ? "text-white"
                            : "border border-border/50 bg-surface-raised text-muted-foreground",
                      )}
                      style={called && !latest ? { backgroundColor: row.color } : undefined}
                    >
                      {n}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
