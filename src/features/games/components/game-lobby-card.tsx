"use client";

import React from "react";
import { GameSession } from "../games.types";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

interface GameLobbyCardProps {
  session: GameSession | null;
  isLoading?: boolean;
}

export function GameLobbyCard({ session, isLoading }: GameLobbyCardProps) {
  const t = useTranslations();

  if (isLoading) {
    return (
      <div className="h-44 w-full animate-pulse rounded-3xl border border-border bg-card p-5" />
    );
  }

  if (!session) {
    return (
      <div className="flex h-44 w-full flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card p-5 text-center">
        <span className="text-2xl mb-1">⏳</span>
        <h3 className="text-sm font-bold text-foreground">No active game round</h3>
        <p className="mt-1 text-xs text-muted-foreground">Upcoming games will start automatically.</p>
      </div>
    );
  }

  const isPlaying = session.status === "PLAYING";
  const isReady = session.status === "READY";
  const isChecking = session.status === "CHECKING";

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors">
      {/* Top row with Game Number and Status Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-purple-700/15 px-2.5 py-1 text-xs font-black tracking-wider text-purple-700 dark:text-amber-400 border border-border">
            GAME #{session.gameNumber}
          </span>
          {session.roundNumber && (
            <span className="text-xs text-muted-foreground font-medium">
              Round {session.roundNumber}
            </span>
          )}
        </div>

        <span
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
            isPlaying
              ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/40 animate-pulse"
              : isReady
              ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
              : isChecking
              ? "bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-500/40 animate-pulse"
              : "bg-surface-raised text-muted-foreground border border-border"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isPlaying
                ? "bg-emerald-500"
                : isReady
                ? "bg-amber-500"
                : isChecking
                ? "bg-purple-500"
                : "bg-muted-foreground"
            }`}
          />
          {session.status}
        </span>
      </div>

      {/* Prize Pool and Entry Fee */}
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-surface-raised p-3.5 border border-border">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("prizePool")}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {session.prizePool.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-muted-foreground">ETB</span>
          </div>
        </div>

        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("cartelaPrice")}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-2xl font-black text-foreground">
              {session.entryFee.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-muted-foreground">ETB</span>
          </div>
        </div>
      </div>

      {/* Action Button */}
      <div className="mt-4">
        {isPlaying || isChecking ? (
          <Link
            href="/play"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
          >
            <span>🎮</span>
            <span>ENTER LIVE ARENA</span>
          </Link>
        ) : (
          <Link
            href="/play"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-700 via-indigo-600 to-amber-500 py-3 text-sm font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
          >
            <span>🎟️</span>
            <span>JOIN ACTIVE ROUND</span>
          </Link>
        )}
      </div>
    </div>
  );
}
