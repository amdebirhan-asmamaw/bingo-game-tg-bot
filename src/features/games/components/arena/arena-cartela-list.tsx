"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { CartelaCard } from "@/features/cartelas/components/cartela-card";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";
import type { CartelaPatternEvaluation } from "../../cartela-pattern-evaluator";

type SortMode = "smart" | "lines" | "manual";
const SORT_MODES: readonly SortMode[] = ["smart", "lines", "manual"];
const SORT_STORAGE_KEY = "fb_cartela_sort_mode";

function readSortMode(): SortMode {
  try {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(SORT_STORAGE_KEY) : null;
    return saved === "smart" || saved === "lines" || saved === "manual" ? saved : "smart";
  } catch {
    return "smart";
  }
}

export interface ArenaCartelaEntry {
  cartela: { id: string; cartelaNumber: number; matrix: number[][] };
  marks: readonly number[];
  evalResult: CartelaPatternEvaluation;
}

interface ArenaCartelaItemProps {
  cartelaId: string;
  cartelaNumber: number;
  matrix: number[][];
  marks: readonly number[];
  /** Comma-joined called numbers present on this card: changes only when one of its numbers is called. */
  calledOnCardKey: string;
  isOneAway: boolean;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
}

const ArenaCartelaItem = memo(function ArenaCartelaItem({
  cartelaId,
  cartelaNumber,
  matrix,
  marks,
  calledOnCardKey,
  isOneAway,
  onToggleMark,
}: ArenaCartelaItemProps) {
  const markedIndices = useMemo(() => new Set(marks), [marks]);
  const calledOnCard = useMemo(
    () => new Set(calledOnCardKey ? calledOnCardKey.split(",").map(Number) : []),
    [calledOnCardKey],
  );
  const handleToggle = useCallback(
    (cellIndex: number) => onToggleMark(cartelaId, cellIndex),
    [cartelaId, onToggleMark],
  );
  return (
    <div className="flex w-full justify-center">
      <CartelaCard
        cartelaNumber={cartelaNumber}
        matrix={matrix}
        markedIndices={markedIndices}
        calledNumbersSet={calledOnCard}
        onToggleMark={handleToggle}
        isOneAway={isOneAway}
      />
    </div>
  );
});

export function ArenaCartelaList({
  entries,
  cellsById,
  calledNumbers,
  onToggleMark,
}: {
  entries: ArenaCartelaEntry[];
  cellsById: ReadonlyMap<string, readonly (number | null)[]>;
  calledNumbers: ReadonlySet<number>;
  onToggleMark: (cartelaId: string, cellIndex: number) => void;
}) {
  const [sortMode, setSortMode] = useState<SortMode>(readSortMode);

  const sorted = useMemo(() => {
    const list = [...entries];
    if (sortMode === "smart") list.sort((a, b) => b.evalResult.sortScore - a.evalResult.sortScore);
    else if (sortMode === "lines") {
      list.sort((a, b) => b.evalResult.completedClassicLineCount - a.evalResult.completedClassicLineCount);
    }
    return list;
  }, [entries, sortMode]);

  const handleToggleMark = useCallback(
    (cartelaId: string, cellIndex: number) => {
      haptics.selection();
      void soundEffects.playSound("card_dab");
      onToggleMark(cartelaId, cellIndex);
    },
    [onToggleMark],
  );

  if (entries.length === 0) return null;

  return (
    <div className="pt-1">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
          My Live Cartelas ({entries.length})
        </h3>
        {entries.length > 1 && (
          <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised p-0.5">
            {SORT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSortMode(mode);
                  try {
                    window.localStorage.setItem(SORT_STORAGE_KEY, mode);
                  } catch {
                    // ignore
                  }
                }}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase transition ${
                  sortMode === mode
                    ? "bg-purple-600 font-black text-white dark:bg-amber-500 dark:text-slate-950"
                    : "text-muted-foreground"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col items-center gap-3.5">
        {sorted.map(({ cartela, marks, evalResult }) => {
          const cells = cellsById.get(cartela.id) ?? [];
          const calledOnCardKey = cells
            .filter((n): n is number => n !== null && calledNumbers.has(n))
            .join(",");
          return (
            <ArenaCartelaItem
              key={cartela.id}
              cartelaId={cartela.id}
              cartelaNumber={cartela.cartelaNumber}
              matrix={cartela.matrix}
              marks={marks}
              calledOnCardKey={calledOnCardKey}
              isOneAway={evalResult.isOneAway}
              onToggleMark={handleToggleMark}
            />
          );
        })}
      </div>
    </div>
  );
}
