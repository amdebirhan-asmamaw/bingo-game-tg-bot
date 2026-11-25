"use client";

import React, { useEffect, useMemo, useState } from "react";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
import { useTranslations } from "next-intl";
import { flattenCartelaMatrix, FREE_CELL_INDEX } from "@/features/cartelas";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { serverClock } from "../live-state-engine";
import type { SessionWinnerResult } from "../games.types";

interface WinnerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  winners: SessionWinnerResult[];
  pauseEndsAt?: number | string | null;
  defaultDisplaySeconds?: number;
  isChainRound?: boolean;
  roundIndex?: number;
}

export function WinnerDialog({
  isOpen,
  onClose,
  winners,
  pauseEndsAt,
  defaultDisplaySeconds = 15,
  isChainRound = false,
  roundIndex,
}: WinnerDialogProps) {
  const t = useTranslations();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(0);
      haptics.notification("success");
      fireConfetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.5 },
      });
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const nowSynced = serverClock.getSyncedNow();
    let targetTime = 0;
    if (pauseEndsAt) {
      targetTime = typeof pauseEndsAt === "string" ? new Date(pauseEndsAt).getTime() : pauseEndsAt;
    }
    if (!Number.isFinite(targetTime) || targetTime <= nowSynced) {
      targetTime = nowSynced + defaultDisplaySeconds * 1000;
    }

    const updateCountdown = () => {
      const diff = Math.max(0, Math.ceil((targetTime - serverClock.getSyncedNow()) / 1000));
      setSecondsRemaining(diff);
      if (diff <= 0) {
        onClose();
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [isOpen, pauseEndsAt, defaultDisplaySeconds, onClose]);

  const safeIndex = Math.min(currentIndex, Math.max(0, winners.length - 1));
  const current = winners[safeIndex];
  const cells = useMemo(
    () => (current?.matrix ? flattenCartelaMatrix(current.matrix) : null),
    [current],
  );
  const winningIndicesSet = useMemo(
    () => new Set(current?.winningIndices || []),
    [current],
  );

  if (!isOpen || !current) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md animate-in fade-in-0">
      <div className="relative w-full max-w-sm rounded-3xl border-2 border-amber-400 bg-card p-5 text-center shadow-2xl shadow-amber-500/30 space-y-4 max-h-[90vh] overflow-y-auto">
        {/* Floating Trophy Icon */}
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-3xl shadow-xl shadow-amber-500/50">
          🏆
        </div>

        <div>
          <h2 className="text-xl font-black tracking-tight text-amber-500">
            {isChainRound && roundIndex ? `Round ${roundIndex} Winner!` : t("winnerWindow")}
          </h2>
          {winners.length > 1 && (
            <p className="text-[11px] font-bold text-amber-400/90 mt-0.5">
              Split Win ({winners.length} Winners) • {safeIndex + 1} of {winners.length}
            </p>
          )}
        </div>

        {/* Winner Summary Card */}
        <div className="rounded-2xl border border-border bg-surface-raised p-3.5 space-y-2 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">
              {current.isMine ? "You Won!" : "Champion"}
            </span>
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-500 border border-amber-500/20 tabular-nums">
              Cartela #{current.cartelaNumber}
            </span>
          </div>
          <p className="text-base font-black text-foreground truncate">
            {current.winnerName}
            {current.isMine ? " (You)" : ""}
          </p>
          {current.phoneNumber && !current.winnerName.includes(current.phoneNumber) && (
            <p className="text-[11px] text-muted-foreground tabular-nums">{current.phoneNumber}</p>
          )}
          {current.completedPatterns.length > 0 && (
            <p className="text-[11px] font-bold text-purple-600 dark:text-amber-300">
              Pattern: {current.completedPatterns.map((p) => p.name || p.key).filter(Boolean).join(", ")}
            </p>
          )}
          {current.lastCalledNumber != null && (
            <p className="text-[10px] font-semibold text-muted-foreground">
              Winning Ball:{" "}
              <strong className="text-foreground">
                {current.lastCalledLetter ? `${current.lastCalledLetter}-` : ""}
                {current.lastCalledNumber}
              </strong>
            </p>
          )}

          <div className="border-t border-border pt-2 flex items-baseline justify-between">
            <span className="text-[10px] font-bold text-muted-foreground uppercase">
              Prize Payout
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-black text-amber-500 tabular-nums">
                {formatMoney(current.amount)}
              </span>
              <span className="text-xs font-bold text-muted-foreground">{CURRENCY}</span>
            </div>
          </div>
        </div>

        {/* 5x5 Winning Board Reveal */}
        {cells && (
          <div className="rounded-2xl border border-border bg-surface-raised p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
              Verified Winning Board
            </p>
            <div className="grid grid-cols-5 gap-1 max-w-[220px] mx-auto">
              {cells.map((num, idx) => {
                const isFree = idx === FREE_CELL_INDEX;
                const isWinningBall = current.winningBallCellIndex === idx;
                const isWinning = isFree || winningIndicesSet.has(idx);

                return (
                  <div
                    key={idx}
                    className={`flex aspect-square items-center justify-center rounded-lg text-[10px] font-bold transition tabular-nums ${
                      isWinningBall
                        ? "bg-emerald-500 text-slate-950 font-black shadow-md ring-2 ring-white scale-105"
                        : isWinning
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
              disabled={safeIndex === 0}
              onClick={() => {
                haptics.selection();
                setCurrentIndex((i) => Math.max(0, i - 1));
              }}
              className="rounded-xl border border-border bg-surface-raised px-3 py-1 text-xs font-bold text-foreground disabled:opacity-30"
            >
              ← Prev
            </button>
            <span className="text-xs font-bold text-foreground tabular-nums">
              {safeIndex + 1} / {winners.length}
            </span>
            <button
              type="button"
              disabled={safeIndex === winners.length - 1}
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
            {isChainRound ? "CONTINUE TO NEXT CHAIN ROUND" : "READY FOR NEXT ROUND"}{" "}
            {secondsRemaining !== null && `(${secondsRemaining}s)`}
          </span>
        </button>
      </div>
    </div>
  );
}
