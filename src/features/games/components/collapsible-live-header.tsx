"use client";

import React, { useState } from "react";
import { Info } from "lucide-react";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import type { CalledBall } from "../live-state-engine";

interface CollapsibleLiveHeaderProps {
  gameNumber?: number | string;
  roundNumber?: number;
  status: string;
  prizePool: number;
  ruleType: string;
  calledBalls: CalledBall[];
  onOpenCallerBoard: () => void;
  onOpenRuleDetail?: () => void;
}

export function CollapsibleLiveHeader({
  gameNumber = "Live",
  roundNumber = 1,
  status,
  prizePool,
  ruleType,
  calledBalls,
  onOpenCallerBoard,
  onOpenRuleDetail,
}: CollapsibleLiveHeaderProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const latestBall = calledBalls.length > 0 ? calledBalls[calledBalls.length - 1] : null;
  const recentBalls = calledBalls.slice(-4, -1).reverse();

  const toggleExpand = () => {
    haptics.selection();
    setIsExpanded((prev) => !prev);
  };

  return (
    <div className="rounded-3xl border border-border bg-card shadow-md transition-all duration-200 overflow-hidden">
      {/* Compact Top Bar */}
      <div
        onClick={toggleExpand}
        className="flex items-center justify-between p-3 cursor-pointer select-none"
      >
        {/* Left: Latest Drawn Ball */}
        <div className="flex items-center gap-2">
          {latestBall ? (
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-300 font-black text-slate-950 shadow-md shadow-amber-500/30 ring-2 ring-amber-400">
              <span className="text-[10px] absolute top-1 left-1.5 opacity-80 leading-none">
                {latestBall.letter}
              </span>
              <span className="text-base font-black mt-1 tabular-nums">{latestBall.number}</span>
            </div>
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-raised border border-border text-lg">
              🎱
            </div>
          )}

          {/* Previous balls mini-strip */}
          <div className="flex items-center gap-1">
            {recentBalls.map((b, idx) => (
              <div
                key={idx}
                className="flex h-7 w-7 items-center justify-center rounded-xl bg-surface-raised border border-border text-[10px] font-bold text-foreground tabular-nums"
              >
                {b.letter}
                {b.number}
              </div>
            ))}
            {calledBalls.length > 0 && (
              <span className="text-[10px] text-muted-foreground ml-1 font-semibold tabular-nums">
                ({calledBalls.length}/75)
              </span>
            )}
          </div>
        </div>

        {/* Right: Prize + Expand Icon */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              haptics.selection();
              onOpenCallerBoard();
            }}
            className="flex items-center gap-1 rounded-xl border border-border bg-surface-raised px-2.5 py-1 text-[11px] font-bold text-foreground hover:border-amber-500/40"
          >
            <span>📋</span>
            <span>Board</span>
          </button>

          <div className="text-right">
            <span className="text-[9px] uppercase tracking-wider text-muted-foreground block">
              Prize
            </span>
            <span className="text-xs font-black text-amber-500 tabular-nums">
              {formatMoney(prizePool)} {CURRENCY}
            </span>
          </div>

          <span className="text-xs text-muted-foreground transition-transform duration-200">
            {isExpanded ? "▲" : "▼"}
          </span>
        </div>
      </div>

      {/* Expanded Details Drawer */}
      {isExpanded && (
        <div className="border-t border-border bg-surface-raised p-3 text-xs space-y-2 animate-in slide-in-from-top-2 duration-150">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Game / Round:</span>
            <span className="font-bold text-foreground">
              Game #{gameNumber} • Round {roundNumber}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Active Rule:</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                haptics.selection();
                onOpenRuleDetail?.();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-purple-500/10 px-2 py-0.5 font-bold text-purple-600 dark:text-purple-400 border border-purple-500/20 hover:bg-purple-500/20"
            >
              <span>{ruleType.replace(/_/g, " ")}</span>
              {onOpenRuleDetail && <Info className="h-3 w-3" />}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Status:</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wide">
              ● {status}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
