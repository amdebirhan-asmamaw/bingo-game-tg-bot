"use client";

import React, { useEffect, useState, useMemo } from "react";
import { fireConfetti } from "@/lib/effects/confetti";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { useTranslations } from "next-intl";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas";

export interface WinnerResultItem {
  winnerName: string;
  prizeAmount: number;
  cartelaNumber: number;
  matrix?: number[][];
  winningIndices?: number[];
}

interface WinnerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  winners?: WinnerResultItem[];
  // Backwards compatibility for single winner props
  winnerName?: string;
  prizeAmount?: number;
  cartelaNumber?: number;
  matrix?: number[][];
  winningIndices?: number[];
  pauseEndsAt?: number | string | null;
}

export function WinnerDialog({
  isOpen,
  onClose,
  winners: winnersProp,
  winnerName = "Lucky Player",
  prizeAmount = 0,
  cartelaNumber,
  matrix,
  winningIndices,
  pauseEndsAt,
}: WinnerDialogProps) {
  const t = useTranslations();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  // Normalize winners list
  const winners: WinnerResultItem[] = useMemo(() => {
    if (winnersProp && winnersProp.length > 0) return winnersProp;
    return [
      {
        winnerName,
        prizeAmount,
        cartelaNumber: cartelaNumber ?? 1,
        matrix,
        winningIndices,
      },
    ];
  }, [winnersProp, winnerName, prizeAmount, cartelaNumber, matrix, winningIndices]);

  useEffect(() => {
    if (isOpen) {
      soundEffects.playSound("winner_window");
      haptics.notification("success");
      fireConfetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.5 },
      });
      // currentIndex starts at 0: the dialog is mounted fresh each time it opens.
    }
  }, [isOpen]);

  // Inter-round countdown timer
  useEffect(() => {
    if (!isOpen) return;

    let targetTime = 0;
    if (pauseEndsAt) {
      targetTime = typeof pauseEndsAt === "string" ? new Date(pauseEndsAt).getTime() : pauseEndsAt;
    } else {
      // Default 15s celebratory pause if not provided
      targetTime = Date.now() + 15000;
    }

    const updateCountdown = () => {
      const diff = Math.max(0, Math.ceil((targetTime - Date.now()) / 1000));
      setSecondsRemaining(diff);
      if (diff <= 0) {
        onClose();
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [isOpen, pauseEndsAt, onClose]);

  if (!isOpen || winners.length === 0) return null;

  const current = winners[currentIndex];
  const cells = current.matrix ? flattenCartelaMatrix(current.matrix) : null;
  const winningIndicesSet = new Set(current.winningIndices || []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in-0">
      <div className="relative w-full max-w-sm rounded-3xl border-2 border-amber-400 bg-card p-5 text-center shadow-2xl shadow-amber-500/30 space-y-4">
        {/* Floating Trophy Icon */}
        <div className="mx-auto -mt-12 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-4xl shadow-xl shadow-amber-500/50 animate-bounce">
          🏆
        </div>

        <div>
          <h2 className="text-2xl font-black tracking-tight text-amber-500">
            {t("winnerWindow")}
          </h2>
          {winners.length > 1 && (
            <p className="text-[11px] font-bold text-amber-400/80 mt-0.5">
              Split Win ({winners.length} Players) • Winner {currentIndex + 1} of {winners.length}
            </p>
          )}
        </div>

        {/* Winner Summary Card */}
        <div className="rounded-2xl border border-border bg-surface-raised p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">
              Champion
            </span>
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-500 border border-amber-500/20">
              Cartela #{current.cartelaNumber}
            </span>
          </div>
          <p className="text-base font-black text-foreground truncate">
            {current.winnerName}
          </p>

          <div className="border-t border-border pt-2 flex items-baseline justify-between">
            <span className="text-[10px] font-bold text-muted-foreground uppercase">
              Prize Payout
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-black text-amber-500">
                {current.prizeAmount.toLocaleString()}
              </span>
              <span className="text-xs font-bold text-muted-foreground">ETB</span>
            </div>
          </div>
        </div>

        {/* 5x5 Winning Board Reveal (if matrix available) */}
        {cells && (
          <div className="rounded-2xl border border-border bg-surface-raised p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Winning Board Reveal
            </p>
            <div className="grid grid-cols-5 gap-1 max-w-[220px] mx-auto">
              {cells.map((num, idx) => {
                const isFree = idx === FREE_CELL_INDEX;
                const isWinning = isFree || winningIndicesSet.has(idx);

                return (
                  <div
                    key={idx}
                    className={`flex aspect-square items-center justify-center rounded-lg text-[10px] font-bold transition ${
                      isWinning
                        ? "bg-amber-400 text-slate-950 font-black shadow-sm ring-1 ring-white"
                        : "bg-card text-muted-foreground border border-border"
                    }`}
                  >
                    {isFree ? "★" : num}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Multi-winner Pagination */}
        {winners.length > 1 && (
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => {
                haptics.selection();
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
              className="rounded-xl border border-border bg-surface-raised px-3 py-1 text-xs font-bold text-foreground disabled:opacity-30"
            >
              ← Prev
            </button>
            <span className="text-xs font-bold text-foreground">
              {currentIndex + 1} / {winners.length}
            </span>
            <button
              type="button"
              disabled={currentIndex === winners.length - 1}
              onClick={() => {
                haptics.selection();
                setCurrentIndex((i) => Math.min(winners.length - 1, i + 1));
              }}
              className="rounded-xl border border-border bg-surface-raised px-3 py-1 text-xs font-bold text-foreground disabled:opacity-30"
            >
              Next →
            </button>
          </div>
        )}

        {/* Action Button with Countdown */}
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onClose();
          }}
          className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 py-3 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/30 transition hover:opacity-95 active:scale-95"
        >
          <span>
            READY FOR NEXT ROUND {secondsRemaining !== null && `(${secondsRemaining}s)`}
          </span>
        </button>
      </div>
    </div>
  );
}
