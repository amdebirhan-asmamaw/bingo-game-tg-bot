"use client";

import React, { memo, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Ban, Info, Trophy } from "lucide-react";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "../cartela-evaluator";
import type { CartelaStatus } from "../cartelas.types";
import { haptics } from "@/lib/telegram/haptics";
import { DABBER_OPTIONS, getSelectedDabber, type DabberOption } from "@/lib/theme/dabber-theme";

interface CartelaCardProps {
  cartelaNumber: number;
  matrix: number[][]; // 5 columns
  markedIndices: Set<number>;
  calledNumbersSet?: ReadonlySet<number>;
  onToggleMark?: (cellIndex: number) => void;
  isInteractive?: boolean;
  /** Authoritative rule evaluation passed from `useArenaMarks` (35-rule engine). */
  isClaimReady?: boolean;
  isOneAway?: boolean;
  winningCellIndices?: ReadonlySet<number>;
  oneAwayCellIndices?: ReadonlySet<number>;
  status?: CartelaStatus;
  blockReason?: string | null;
  activeNumberWhenBlocked?: number | null;
  onInspectBlocked?: () => void;
  footerSlot?: React.ReactNode;
}

// B-I-N-G-O column tokens matching Flutter AppBranding
const COLUMN_HEADERS = [
  { letter: "B", bg: "bg-[#2196F3]", text: "text-white" },
  { letter: "I", bg: "bg-[#E53935]", text: "text-white" },
  { letter: "N", bg: "bg-[#43A047]", text: "text-white" },
  { letter: "G", bg: "bg-[#8E24AA]", text: "text-white" },
  { letter: "O", bg: "bg-[#FB8C00]", text: "text-white" },
];

const EMPTY_SET: ReadonlySet<number> = new Set();

/** Memoized: pass stable props to skip unnecessary re-renders during ball draws. */
export const CartelaCard = memo(function CartelaCard({
  cartelaNumber,
  matrix,
  markedIndices,
  calledNumbersSet = EMPTY_SET,
  onToggleMark,
  isInteractive = true,
  isClaimReady = false,
  isOneAway = false,
  winningCellIndices = EMPTY_SET,
  oneAwayCellIndices = EMPTY_SET,
  status = "REGISTERED",
  blockReason,
  activeNumberWhenBlocked,
  onInspectBlocked,
  footerSlot,
}: CartelaCardProps) {
  const cells = useMemo(() => flattenCartelaMatrix(matrix), [matrix]);
  // SSR-safe default; load persisted dabber in useEffect to prevent hydration mismatch.
  const [dabber, setDabber] = useState<DabberOption>(DABBER_OPTIONS[0]);

  useEffect(() => {
    setDabber(getSelectedDabber());
    const handleStorage = () => setDabber(getSelectedDabber());
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const isBlocked = status === "BLOCKED";
  const isWinner = status === "WINNER";
  const isReady = isClaimReady && !isBlocked && !isWinner;
  const effectiveOneAway = isOneAway && !isReady && !isBlocked && !isWinner;

  const handleCellClick = (index: number) => {
    if (!isInteractive || isBlocked || index === FREE_CELL_INDEX) return;
    haptics.selection();
    onToggleMark?.(index);
  };

  return (
    <div
      className={`relative w-full max-w-[340px] overflow-hidden rounded-3xl border-2 p-3 shadow-xl backdrop-blur-md transition-all duration-200 ${
        isBlocked
          ? "border-rose-500/70 bg-card/85 opacity-80"
          : isWinner
            ? "border-emerald-400 bg-card ring-4 ring-emerald-400/40 shadow-emerald-500/30"
            : isReady
              ? "border-amber-400 bg-card ring-4 ring-amber-400/50 shadow-amber-500/30 scale-[1.01]"
              : effectiveOneAway
                ? "border-red-500/80 bg-card ring-2 ring-red-500/70 shadow-md shadow-red-500/20"
                : "border-border bg-card hover:border-amber-500/30"
      }`}
    >
      {/* Top Banner: Card number + Outcome / Alert Chip */}
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className="rounded-xl bg-surface-raised border border-border px-2.5 py-0.5 text-xs font-black tracking-wider text-foreground tabular-nums">
          CARTELA #{cartelaNumber}
        </span>

        {isBlocked ? (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onInspectBlocked?.();
            }}
            className="flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white shadow-sm"
          >
            <Ban className="h-3 w-3" />
            <span>BLOCKED</span>
            <Info className="h-3 w-3 opacity-85" />
          </button>
        ) : isWinner ? (
          <span className="flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-black text-slate-950 shadow-sm">
            <Trophy className="h-3 w-3" />
            <span>WINNER</span>
          </span>
        ) : isReady ? (
          <span className="flex items-center gap-1 animate-bounce rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-black text-slate-950 shadow-sm">
            ⭐ BINGO READY!
          </span>
        ) : effectiveOneAway ? (
          <span className="flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm">
            ⚡ 1 TO BINGO
          </span>
        ) : null}
      </div>

      {/* Inline Blocked Reason Banner */}
      {isBlocked && (blockReason || activeNumberWhenBlocked != null) && (
        <div className="mb-2 flex items-start gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            {blockReason && <p className="leading-snug">{blockReason}</p>}
            {activeNumberWhenBlocked != null && (
              <p className="mt-0.5 opacity-85">Active ball at claim: #{activeNumberWhenBlocked}</p>
            )}
          </div>
        </div>
      )}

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
          const isWinningCell = winningCellIndices.has(index);
          const isOneAwayTarget = !isMarked && oneAwayCellIndices.has(index);

          return (
            <button
              key={index}
              type="button"
              disabled={!isInteractive || isBlocked || isFree}
              onClick={() => handleCellClick(index)}
              className={`relative flex aspect-square items-center justify-center rounded-2xl text-sm font-bold transition-all duration-150 active:scale-95 ${
                isFree
                  ? "bg-amber-500/20 text-amber-500 border border-amber-400/50 font-black"
                  : isWinningCell
                    ? "bg-amber-400 text-slate-950 font-black shadow-md shadow-amber-400/50 scale-[1.03] ring-2 ring-white"
                    : isMarked
                      ? `${dabber?.twBg || "bg-purple-600"} text-white shadow-sm ring-1 ring-white/40`
                      : isOneAwayTarget
                        ? "bg-rose-500/15 text-rose-600 dark:text-rose-300 border-2 border-rose-500 animate-pulse font-black"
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

      {footerSlot && <div className="mt-3">{footerSlot}</div>}
    </div>
  );
});
