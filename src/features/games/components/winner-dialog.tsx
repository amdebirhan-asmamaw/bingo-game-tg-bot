"use client";

import React, { useEffect } from "react";
import confetti from "canvas-confetti";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { useI18n } from "@/lib/i18n/i18n-provider";

interface WinnerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  winnerName?: string;
  prizeAmount?: number;
  cartelaNumber?: number;
}

export function WinnerDialog({
  isOpen,
  onClose,
  winnerName = "Lucky Player",
  prizeAmount = 0,
  cartelaNumber,
}: WinnerDialogProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (isOpen) {
      soundEffects.playSound("winner_window");
      haptics.notification("success");
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.5 },
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-sm rounded-3xl border-2 border-amber-400 bg-gradient-to-b from-slate-900 via-slate-900 to-amber-950/40 p-6 text-center text-white shadow-2xl shadow-amber-500/30">
        <div className="mx-auto -mt-12 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-4xl shadow-xl shadow-amber-500/50 animate-bounce">
          🏆
        </div>

        <h2 className="mt-4 text-2xl font-black tracking-tight text-amber-300">
          {t("winnerWindow")}
        </h2>

        <div className="mt-3 rounded-2xl bg-slate-800/80 p-4 border border-slate-700/60">
          <p className="text-xs text-slate-400">Winner</p>
          <p className="text-lg font-bold text-white">{winnerName}</p>

          {cartelaNumber && (
            <p className="mt-1 text-xs text-blue-400 font-semibold">
              Winning Cartela: #{cartelaNumber}
            </p>
          )}

          <div className="mt-3 border-t border-slate-700/60 pt-3">
            <p className="text-xs text-slate-400">Prize Amount</p>
            <div className="mt-1 flex items-baseline justify-center gap-1 text-3xl font-black text-amber-400">
              <span>{prizeAmount.toLocaleString()}</span>
              <span className="text-sm font-bold text-slate-400">ETB</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-2xl bg-amber-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 transition hover:bg-amber-400 active:scale-95"
        >
          CONTINUE
        </button>
      </div>
    </div>
  );
}
