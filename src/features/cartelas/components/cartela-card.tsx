"use client";

import React, { useState, useEffect } from "react";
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
}

const COLUMN_HEADERS = [
  { letter: "B", color: "bg-red-500 text-white" },
  { letter: "I", color: "bg-sky-500 text-white" },
  { letter: "N", color: "bg-emerald-500 text-white" },
  { letter: "G", color: "bg-amber-500 text-white" },
  { letter: "O", color: "bg-purple-500 text-white" },
];

export function CartelaCard({
  cartelaNumber,
  matrix,
  markedIndices,
  calledNumbersSet = new Set(),
  onToggleMark,
  isInteractive = true,
}: CartelaCardProps) {
  const cells = flattenCartelaMatrix(matrix);
  const evaluation = evaluateCartelaPatterns(markedIndices);
  const [dabber, setDabber] = useState<DabberOption | null>(null);

  useEffect(() => {
    setDabber(getSelectedDabber());
  }, []);

  const handleCellClick = (index: number) => {
    if (!isInteractive || index === FREE_CELL_INDEX) return;
    haptics.selection();
    onToggleMark?.(index);
  };

  return (
    <div
      className={`relative w-full max-w-[340px] overflow-hidden rounded-2xl border-2 bg-slate-900/90 p-2.5 shadow-xl backdrop-blur-md transition-all ${
        evaluation.hasWinningPattern
          ? "border-amber-400 ring-4 ring-amber-400/40 shadow-amber-500/20"
          : "border-slate-800 hover:border-slate-700"
      }`}
    >
      {/* Header with Cartela Number and Status */}
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="rounded-md bg-slate-800 px-2.5 py-0.5 text-xs font-bold tracking-wider text-slate-300">
          CARTELA #{cartelaNumber}
        </span>
        {evaluation.hasWinningPattern && (
          <span className="flex items-center gap-1 animate-pulse rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
            ⭐ BINGO READY!
          </span>
        )}
      </div>

      {/* Column Headers B-I-N-G-O */}
      <div className="grid grid-cols-5 gap-1.5 mb-1.5 text-center">
        {COLUMN_HEADERS.map((h) => (
          <div
            key={h.letter}
            className={`flex h-7 items-center justify-center rounded-lg text-xs font-black shadow-sm ${h.color}`}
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
              className={`relative flex aspect-square items-center justify-center rounded-xl text-sm font-bold transition-all duration-150 active:scale-95 ${
                isFree
                  ? "bg-amber-500/20 text-amber-400 border border-amber-400/40"
                  : isWinningCell
                  ? "bg-amber-400 text-slate-950 shadow-md shadow-amber-400/50 scale-[1.02]"
                  : isMarked
                  ? `${dabber?.twBg || "bg-blue-600"} text-white shadow-sm shadow-blue-500/30`
                  : isCalled
                  ? "bg-slate-800 text-amber-300 border border-amber-500/50 animate-pulse"
                  : "bg-slate-800/80 text-slate-200 hover:bg-slate-700/80 border border-slate-700/40"
              }`}
            >
              {isFree ? (
                <span className="text-[10px] font-black tracking-tight">FREE</span>
              ) : (
                num
              )}

              {/* Small marker dot if called but not yet marked */}
              {!isMarked && isCalled && (
                <span className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
