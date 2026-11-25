"use client";

import React, { useEffect, useRef, useState } from "react";
import { Timer, Trophy } from "lucide-react";
import { CountdownTargetTracker, serverClock } from "../live-state-engine";

interface WinnerWindowBannerProps {
  winnerWindowEndsAt?: string | null;
  isChainPause?: boolean;
  roundPausedUntil?: string | null;
}

export function WinnerWindowBanner({
  winnerWindowEndsAt,
  isChainPause = false,
  roundPausedUntil,
}: WinnerWindowBannerProps) {
  const targetIso = isChainPause ? roundPausedUntil : winnerWindowEndsAt;
  const trackerRef = useRef(new CountdownTargetTracker());
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  useEffect(() => {
    const tick = () => {
      setSecondsLeft(trackerRef.current.readSeconds(targetIso, serverClock.getSyncedNow()));
    };
    tick();
    const timer = setInterval(tick, 400);
    return () => clearInterval(timer);
  }, [targetIso]);

  const isFinalizing = !isChainPause && Boolean(targetIso) && secondsLeft <= 0;

  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-sm ${
        isChainPause
          ? "border-purple-500/40 bg-purple-500/10 text-purple-900 dark:text-purple-200"
          : "border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-200"
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
        <div className="min-w-0">
          <p className="text-xs font-black">
            {isChainPause
              ? "Round Complete — Winner Showcase"
              : isFinalizing
                ? "Finalizing Winners..."
                : "Winner Window Open — Claim Now!"}
          </p>
          <p className="text-[10px] opacity-85">
            {isChainPause
              ? "Next chain round resumes automatically when pause ends."
              : isFinalizing
                ? "Calculating verified payouts & revealing winning cards."
                : "Simultaneous valid claims split the round prize equally."}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 rounded-xl bg-card px-2.5 py-1.5 text-xs font-black text-foreground border border-border tabular-nums">
        <Timer className="h-3.5 w-3.5 text-amber-500" />
        <span>{isFinalizing ? "..." : `${secondsLeft}s`}</span>
      </div>
    </div>
  );
}
