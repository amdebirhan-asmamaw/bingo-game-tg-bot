"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { leaderboardApi, LeaderboardPeriod } from "@/features/leaderboard/leaderboard.api";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function LeaderboardPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<LeaderboardPeriod>("TODAY");

  useTelegramBackButton(() => {
    router.replace("/");
  }, true);

  const { data, isLoading } = useQuery({
    queryKey: ["leaderboard", "champions", period],
    queryFn: () => leaderboardApi.getChampions(period),
    staleTime: 1000 * 60 * 2,
  });

  const items = data?.items || [];
  const top1 = items.find((i) => i.rank === 1);
  const top2 = items.find((i) => i.rank === 2);
  const top3 = items.find((i) => i.rank === 3);
  const rest = items.filter((i) => i.rank > 3);

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div>
        <h2 className="text-xl font-black text-white">House Champions</h2>
        <p className="text-xs text-slate-400">Top Bingo players and prize winners</p>
      </div>

      {/* Period Chips */}
      <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1 text-xs font-bold">
        {(
          [
            { id: "TODAY", label: "Today" },
            { id: "WEEK", label: "This Week" },
            { id: "ALL_TIME", label: "All Time" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptics.selection();
              setPeriod(tab.id);
            }}
            className={`flex-1 rounded-lg py-1.5 transition ${
              period === tab.id
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-slate-900 border border-slate-800" />
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <span className="text-3xl mb-2">🏆</span>
          <p className="text-sm font-bold text-slate-300">No Champions Yet</p>
          <p className="mt-1 text-xs text-slate-500">Play live rounds to claim the #1 spot!</p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 gap-2 pt-4 items-end text-center">
            {/* 2nd Place */}
            {top2 && (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 border-2 border-slate-500 text-xl font-black text-slate-300 shadow-md">
                  🥈
                </div>
                <p className="mt-1 text-xs font-black text-white truncate max-w-[80px]">
                  {top2.playerName}
                </p>
                <p className="text-[10px] font-bold text-amber-400">
                  {top2.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-16 w-full rounded-t-xl bg-slate-800/80 flex items-center justify-center font-black text-slate-400 text-sm">
                  #2
                </div>
              </div>
            )}

            {/* 1st Place */}
            {top1 && (
              <div className="flex flex-col items-center -mt-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 border-2 border-amber-300 text-3xl font-black text-slate-950 shadow-xl shadow-amber-500/30">
                  👑
                </div>
                <p className="mt-1 text-xs font-black text-amber-300 truncate max-w-[90px]">
                  {top1.playerName}
                </p>
                <p className="text-[11px] font-black text-amber-400">
                  {top1.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-24 w-full rounded-t-xl bg-gradient-to-t from-amber-600/30 to-amber-500/20 border-t-2 border-amber-500/40 flex items-center justify-center font-black text-amber-300 text-lg">
                  #1
                </div>
              </div>
            )}

            {/* 3rd Place */}
            {top3 && (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 border-2 border-amber-700 text-xl font-black text-amber-600 shadow-md">
                  🥉
                </div>
                <p className="mt-1 text-xs font-black text-white truncate max-w-[80px]">
                  {top3.playerName}
                </p>
                <p className="text-[10px] font-bold text-amber-400">
                  {top3.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-12 w-full rounded-t-xl bg-slate-800/80 flex items-center justify-center font-black text-slate-400 text-sm">
                  #3
                </div>
              </div>
            )}
          </div>

          {/* Ranks 4+ Table */}
          {rest.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-slate-800 bg-slate-900/80 p-3">
              {rest.map((champ) => (
                <div
                  key={champ.userId}
                  className="flex items-center justify-between rounded-xl bg-slate-950/40 p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 text-center font-black text-slate-400">
                      #{champ.rank}
                    </span>
                    <div>
                      <p className="font-bold text-white">{champ.playerName}</p>
                      <p className="text-[10px] text-slate-500">{champ.totalWins} wins</p>
                    </div>
                  </div>

                  <p className="font-bold text-amber-400">
                    {champ.totalPrizeWon.toLocaleString()} {CURRENCY}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Floating My Rank Banner */}
      {data?.myRank && (
        <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-slate-800 bg-slate-950/95 p-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-md items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600 font-black text-white">
                #{data.myRank.rank}
              </span>
              <div>
                <p className="font-bold text-white">My Rank</p>
                <p className="text-[10px] text-slate-400">{data.myRank.totalWins} wins</p>
              </div>
            </div>

            <p className="font-black text-amber-400">
              {data.myRank.totalPrizeWon.toLocaleString()} {CURRENCY}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
