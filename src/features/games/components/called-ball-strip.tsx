"use client";

import React from "react";

interface CalledBall {
  number: number;
  letter: string;
  order: number;
}

interface CalledBallStripProps {
  balls: CalledBall[];
  onOpenBoard?: () => void;
}

const LETTER_COLORS: Record<string, string> = {
  B: "bg-[#2196F3] border-blue-400 text-white shadow-blue-500/40",
  I: "bg-[#E53935] border-red-400 text-white shadow-red-500/40",
  N: "bg-[#43A047] border-green-400 text-white shadow-green-500/40",
  G: "bg-[#8E24AA] border-purple-400 text-white shadow-purple-500/40",
  O: "bg-[#FB8C00] border-amber-400 text-white shadow-amber-500/40",
};

export function CalledBallStrip({ balls, onOpenBoard }: CalledBallStripProps) {
  const latestBall = balls[balls.length - 1];
  const previousBalls = balls.slice(0, -1).reverse();

  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition-colors">
      {/* Latest Drawn Ball */}
      <div className="flex flex-col items-center">
        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          Current
        </span>
        {latestBall ? (
          <div
            className={`mt-1 flex h-14 w-14 flex-col items-center justify-center rounded-2xl border-2 font-black shadow-lg animate-bounce ${
              LETTER_COLORS[latestBall.letter] || "bg-purple-700 text-white"
            }`}
          >
            <span className="text-[10px] leading-none opacity-80">
              {latestBall.letter}
            </span>
            <span className="text-xl leading-none">{latestBall.number}</span>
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
          <span>Recent Balls ({balls.length}/75)</span>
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
                <span className="text-xs leading-none">{b.number}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
