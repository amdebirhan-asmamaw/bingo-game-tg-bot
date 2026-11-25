"use client";

import React, { useEffect, useState } from "react";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { serverClock, type WinnerWindowEntry } from "../live-state-engine";
import { secondsUntilIso } from "../live-presentation-phase";

interface CalledBall {
  number: number;
  letter: string;
  order: number;
}

interface CalledBallStripProps {
  balls: CalledBall[];
  onOpenBoard?: () => void;
  nextAutoCallAt?: string | null;
  noWinnerGraceEndsAt?: string | null;
  isChecking?: boolean;
  isSyncing?: boolean;
  isConnected?: boolean;
  onRefresh?: () => void;
  winnerWindowEntries?: WinnerWindowEntry[];
}

const LETTER_COLORS: Record<string, string> = {
  B: "bg-[#2196F3] border-blue-400 text-white shadow-blue-500/40",
  I: "bg-[#E53935] border-red-400 text-white shadow-red-500/40",
  N: "bg-[#43A047] border-green-400 text-white shadow-green-500/40",
  G: "bg-[#8E24AA] border-purple-400 text-white shadow-purple-500/40",
  O: "bg-[#FB8C00] border-amber-400 text-white shadow-amber-500/40",
};

export function CalledBallStrip({
  balls,
  onOpenBoard,
  nextAutoCallAt,
  noWinnerGraceEndsAt,
  isChecking = false,
  isSyncing = false,
  isConnected = true,
  onRefresh,
  winnerWindowEntries = [],
}: CalledBallStripProps) {
  const [nowMs, setNowMs] = useState<number>(() => serverClock.getSyncedNow());

  useEffect(() => {
    if (!nextAutoCallAt && !noWinnerGraceEndsAt) return;
    const timer = setInterval(() => setNowMs(serverClock.getSyncedNow()), 500);
    return () => clearInterval(timer);
  }, [nextAutoCallAt, noWinnerGraceEndsAt]);

  const latestBall = balls[balls.length - 1];
  const previousBalls = balls.slice(0, -1).reverse();

  const nextCallLabel = (() => {
    if (isChecking) return "Checking bingo...";
    if (balls.length >= 75) {
      if (noWinnerGraceEndsAt) {
        const graceSec = secondsUntilIso(noWinnerGraceEndsAt, nowMs);
        return graceSec > 0 ? `All 75 drawn · Grace ${graceSec}s` : "All 75 drawn";
      }
      return "All 75 drawn";
    }
    if (!nextAutoCallAt) return null;
    const targetMs = new Date(nextAutoCallAt).getTime();
    if (!Number.isFinite(targetMs)) return null;
    const diffMs = targetMs - nowMs;
    if (diffMs < -2000) return "Syncing...";
    if (diffMs <= 0) return "Calling...";
    const secs = Math.ceil(diffMs / 1000);
    return balls.length === 0 ? `First ball in ${secs}s` : `Next ball in ${secs}s`;
  })();

  return (
    <div className="space-y-2 rounded-2xl border border-border bg-card p-3 shadow-sm transition-colors">
      {/* Status & Next Ball Countdown Bar */}
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${
              isConnected
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
            }`}
          >
            {isConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            <span>{isSyncing ? "Syncing" : isConnected ? "Live" : "Reconnecting"}</span>
          </span>
          {nextCallLabel && (
            <span className="font-bold text-muted-foreground tabular-nums">{nextCallLabel}</span>
          )}
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-raised px-2 py-0.5 font-bold text-muted-foreground hover:text-foreground"
            aria-label="Sync called balls"
          >
            <RefreshCw className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
        )}
      </div>

      {/* Main Ball Row */}
      <div className="flex w-full items-center gap-3">
        {/* Latest Drawn Ball */}
        <div className="flex flex-col items-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Current
          </span>
          {latestBall ? (
            <div
              className={`mt-1 flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 font-black shadow-lg ${
                LETTER_COLORS[latestBall.letter] || "bg-purple-700 text-white"
              }`}
            >
              <span className="text-[10px] leading-none opacity-80">{latestBall.letter}</span>
              <span className="text-xl leading-none tabular-nums">{latestBall.number}</span>
            </div>
          ) : (
            <div className="mt-1 flex h-14 w-14 items-center justify-center rounded-2xl border border-dashed border-border bg-surface-raised text-xs text-muted-foreground">
              Waiting
            </div>
          )}
        </div>

        {/* Previously Called Balls Carousel */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between pb-1 text-[10px] font-semibold text-muted-foreground">
            <span className="tabular-nums">Recent Balls ({balls.length}/75)</span>
            {onOpenBoard && (
              <button
                type="button"
                onClick={onOpenBoard}
                className="text-purple-700 dark:text-amber-400 hover:opacity-80 font-bold"
              >
                View Board ↗
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
            {previousBalls.length === 0 ? (
              <span className="text-xs text-muted-foreground italic">No previous balls</span>
            ) : (
              previousBalls.map((b) => (
                <div
                  key={`${b.letter}-${b.number}-${b.order}`}
                  className={`flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-xl border text-xs font-black shadow-sm ${
                    LETTER_COLORS[b.letter] || "bg-surface-raised text-foreground"
                  }`}
                >
                  <span className="text-[8px] leading-none opacity-75">{b.letter}</span>
                  <span className="text-xs leading-none tabular-nums">{b.number}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Live Winner Window Cartela Chips */}
      {winnerWindowEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-2">
          <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
            Claimed:
          </span>
          {winnerWindowEntries.map((entry) => (
            <span
              key={entry.gameCartelaId}
              className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${
                entry.isMine
                  ? "bg-emerald-500 text-slate-950"
                  : "border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              🏆 #{entry.cartelaNumber}
              {entry.isMine ? " (You)" : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
