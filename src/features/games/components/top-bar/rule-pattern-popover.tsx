"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, Info } from "lucide-react";
import { FREE_CELL_INDEX } from "@/features/cartelas/cartela-evaluator";
import { haptics } from "@/lib/telegram/haptics";
import { BINGO_COLUMN_COLORS, BINGO_LETTERS } from "@/lib/theme/bingo-colors";
import { cn } from "@/lib/utils";
import { getRulePreviewSamples } from "../../patterns/game-rule-catalog";

interface RulePatternPopoverProps {
  ruleKey?: string | null;
  ruleName: string;
  className?: string;
}

/**
 * Compact `(i)` trigger that reveals an inline 5×5 pattern preview popover
 * (mirrors mobile `GameRuleInfoPreview` without opening a modal dialog).
 */
export function RulePatternPopover({ ruleKey, ruleName, className }: RulePatternPopoverProps) {
  const [open, setOpen] = useState(false);
  const [sampleIdx, setSampleIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const samples = getRulePreviewSamples(ruleKey);
  const sample = samples[sampleIdx % samples.length] ?? samples[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative inline-flex items-center", className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          haptics.selection();
          setOpen((v) => !v);
        }}
        aria-label={ruleName}
        aria-expanded={open}
        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-foreground active:scale-95"
      >
        <Info className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-full z-40 mt-1.5 w-44 rounded-2xl border border-border bg-popover p-2.5 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-150"
        >
          <div className="mb-1.5 flex items-center justify-between gap-1">
            <span className="truncate text-[11px] font-black">{ruleName}</span>
            {samples.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSampleIdx((i) => (i + 1) % samples.length);
                }}
                className="inline-flex items-center gap-0.5 rounded-md border border-border bg-surface-raised px-1.5 py-0.5 text-[9px] font-bold text-muted-foreground"
              >
                <span>{ (sampleIdx % samples.length) + 1}/{samples.length}</span>
                <ChevronRight className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          <RulePatternPreviewGrid cells={sample?.cells ?? []} />

          {sample?.label && (
            <p className="mt-1.5 truncate text-center text-[10px] font-semibold text-muted-foreground">
              {sample.label}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** 5×5 B-I-N-G-O preview with the pattern's cells lit (FREE shown as ★). */
export function RulePatternPreviewGrid({
  cells,
  className,
}: {
  cells: readonly number[];
  className?: string;
}) {
  const activeCells = new Set(cells);
  return (
    <div className={className}>
      <div className="mb-1 grid grid-cols-5 gap-[2px]">
        {BINGO_LETTERS.map((l) => (
          <div
            key={l}
            className="flex h-4 items-center justify-center rounded text-[9px] font-black"
            style={{ color: BINGO_COLUMN_COLORS[l], backgroundColor: `${BINGO_COLUMN_COLORS[l]}24` }}
          >
            {l}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-[2px]">
        {Array.from({ length: 25 }, (_, idx) => {
          const isFree = idx === FREE_CELL_INDEX;
          const isHit = activeCells.has(idx);
          return (
            <div
              key={idx}
              className={cn(
                "flex aspect-square items-center justify-center rounded-[4px] text-[8px] font-black",
                isHit
                  ? "bg-amber-400 text-slate-950"
                  : isFree
                    ? "bg-emerald-600 text-white"
                    : "border border-border/60 bg-surface-raised",
              )}
            >
              {isFree ? "★" : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}
