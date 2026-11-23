"use client";

import React, { memo, useEffect, useMemo, useState } from "react";
import { flattenCartelaMatrix, FREE_CELL_INDEX, evaluateCartelaPatterns } from "../cartela-evaluator";
import { haptics } from "@/lib/telegram/haptics";
import { getSelectedDabber, type DabberOption } from "@/lib/theme/dabber-theme";

interface CartelaCardProps {
  cartelaNumber: number;
  matrix: number[][]; // 5 columns
  markedIndices: Set<number>;
  calledNumbersSet?: Set<number>;
  onToggleMark?: (cellIndex: number) => void;
  isInteractive?: boolean;
  isOneAway?: boolean;
}

// B-I-N-G-O column tokens matching Flutter AppBranding
const COLUMN_HEADERS = [
  { letter: "B", bg: "bg-[#2196F3]", text: "text-white" },
  { letter: "I", bg: "bg-[#E53935]", text: "text-white" },
  { letter: "N", bg: "bg-[#43A047]", text: "text-white" },
  { letter: "G", bg: "bg-[#8E24AA]", text: "text-white" },
  { letter: "O", bg: "bg-[#FB8C00]", text: "text-white" },
];

const EMPTY_CALLED: Set<number> = new Set();

/** Memoized: pass stable `markedIndices` / `calledNumbersSet` / `onToggleMark` to skip re-renders. */
export const CartelaCard = memo(function CartelaCard({
  cartelaNumber,
  matrix,
  markedIndices,
  calledNumbersSet = EMPTY_CALLED,
  onToggleMark,
  isInteractive = true,
  isOneAway = false,
}: CartelaCardProps) {
  const cells = useMemo(() => flattenCartelaMatrix(matrix), [matrix]);
  const evaluation = useMemo(() => evaluateCartelaPatterns(markedIndices), [markedIndices]);
  const [dabber, setDabber] = useState<DabberOption>(() => getSelectedDabber());

  // Listen to local dabber change if changed elsewhere
  useEffect(() => {
    const handleStorage = () => {
      setDabber(getSelectedDabber());
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const handleCellClick = (index: number) => {
    if (!isInteractive || index === FREE_CELL_INDEX) return;
    haptics.selection();
    onToggleMark?.(index);
  };

  const isReady = evaluation.hasWinningPattern;

  return (
    <div
      className={`relative w-full max-w-[340px] overflow-hidden rounded-3xl border-2 p-3 shadow-xl backdrop-blur-md transition-all duration-200 ${
        isReady
          ? "border-amber-400 bg-card ring-4 ring-amber-400/50 shadow-amber-500/30 scale-[1.01]"
          : isOneAway
          ? "border-red-500/80 bg-card ring-2 ring-red-500/70 shadow-md shadow-red-500/20 animate-pulse"
          : "border-border bg-card hover:border-amber-500/30"
      }`}
    >
      {/* Top Banner: Card number + Alert Chip */}
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="rounded-xl bg-surface-raised border border-border px-2.5 py-0.5 text-xs font-black tracking-wider text-foreground">
          CARTELA #{cartelaNumber}
        </span>
        {isReady ? (
          <span className="flex items-center gap-1 animate-bounce rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-black text-slate-950 shadow-sm">
            ⭐ BINGO READY!
          </span>
        ) : isOneAway ? (
          <span className="flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm">
            ⚡ 1 TO BINGO
          </span>
        ) : null}
      </div>

      {/* B-I-N-G-O Headers */}
      <div className="grid grid-cols-5 gap-1.5 mb-1.5 text-center">
        {COLUMN_HEADERS.map((h) => (
          <div
            key={h.letter}
            className={`flex h-7 items-center justify-center rounded-xl text-xs font-black shadow-sm ${h.bg} ${h.text}`}
          >
            {h.letter}
          </div>
        ))}
      </div>

      {/* 5x5 Number Grid */}
      <div className="grid grid-cols-5 gap-1.5">
        {cells.map((num, index) => {
          const isFree = index === FREE_CELL_INDEX;
          const isMarked = isFree || markedIndices.has(index);
          const isCalled = num !== null && calledNumbersSet.has(num);
          const isWinningCell = evaluation.winningCells.has(index);

          return (
            <button
              key={index}
              type="button"
              disabled={!isInteractive || isFree}
              onClick={() => handleCellClick(index)}
              className={`relative flex aspect-square items-center justify-center rounded-2xl text-sm font-bold transition-all duration-150 active:scale-95 ${
                isFree
                  ? "bg-amber-500/20 text-amber-500 border border-amber-400/50 font-black"
                  : isWinningCell
                  ? "bg-amber-400 text-slate-950 font-black shadow-md shadow-amber-400/50 scale-[1.03] ring-2 ring-white"
                  : isMarked
                  ? `${dabber?.twBg || "bg-purple-600"} text-white shadow-sm ring-1 ring-white/40`
                  : isCalled
                  ? "bg-surface-raised text-amber-500 border-2 border-amber-400 animate-pulse font-black"
                  : "bg-surface-raised text-foreground hover:border-amber-500/30 border border-border"
              }`}
            >
              {isFree ? (
                <span className="text-[10px] font-black tracking-tight">FREE</span>
              ) : (
                num
              )}

              {/* Marker dot if called by master but player hasn't marked yet */}
              {!isMarked && isCalled && (
                <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
});
