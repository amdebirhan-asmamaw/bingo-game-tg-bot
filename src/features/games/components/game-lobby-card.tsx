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
      <div className="h-44 w-full animate-pulse rounded-3xl border border-slate-800 bg-slate-900/60 p-5" />
    );
  }

  if (!session) {
    return (
      <div className="flex h-44 w-full flex-col items-center justify-center rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-5 text-center">
        <span className="text-2xl mb-1">⏳</span>
        <h3 className="text-sm font-bold text-slate-300">No active game round</h3>
        <p className="mt-1 text-xs text-slate-500">Upcoming games will start automatically.</p>
      </div>
    );
  }

  const isPlaying = session.status === "PLAYING";
  const isReady = session.status === "READY";
  const isChecking = session.status === "CHECKING";

  return (
    <div className="relative overflow-hidden rounded-3xl border-2 border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/40 p-5 shadow-2xl backdrop-blur-xl">
      {/* Top row with Game Number and Status Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-blue-600/20 px-2.5 py-1 text-xs font-black tracking-wider text-blue-400 border border-blue-500/30">
            GAME #{session.gameNumber}
          </span>
          {session.roundNumber && (
            <span className="text-xs text-slate-400 font-medium">
              Round {session.roundNumber}
            </span>
          )}
        </div>

        <span
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
            isPlaying
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse"
              : isReady
              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
              : isChecking
              ? "bg-purple-500/20 text-purple-300 border border-purple-500/40 animate-pulse"
              : "bg-slate-800 text-slate-400"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isPlaying
                ? "bg-emerald-400"
                : isReady
                ? "bg-amber-400"
                : isChecking
                ? "bg-purple-400"
                : "bg-slate-500"
            }`}
          />
          {session.status}
        </span>
      </div>

      {/* Prize Pool and Entry Fee */}
      <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-slate-950/50 p-3.5 border border-slate-800/80">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t("prizePool")}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-2xl font-black text-amber-400">
              {session.prizePool.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-slate-400">ETB</span>
          </div>
        </div>

        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t("cartelaPrice")}
          </span>
          <div className="mt-0.5 flex items-baseline gap-1">
            <span className="text-2xl font-black text-white">
              {session.entryFee.toLocaleString()}
            </span>
            <span className="text-xs font-bold text-slate-400">ETB</span>
          </div>
        </div>
      </div>

      {/* Action Button */}
      <div className="mt-4">
        {isPlaying || isChecking ? (
          <Link
            href="/play"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-500 py-3 text-sm font-black text-white shadow-lg shadow-emerald-600/30 transition hover:brightness-110 active:scale-95"
          >
            <span>🎮</span>
            <span>ENTER LIVE ARENA</span>
          </Link>
        ) : (
          <Link
            href="/cartelas"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 active:scale-95"
          >
            <span>🎟️</span>
            <span>REGISTER CARTELAS</span>
          </Link>
        )}
      </div>
    </div>
  );
}
