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
        <h2 className="text-xl font-black text-foreground">House Champions</h2>
        <p className="text-xs text-muted-foreground">Top Bingo players and prize winners</p>
      </div>

      {/* Period Chips */}
      <div className="flex rounded-xl border border-border bg-card p-1 text-xs font-bold">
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
                ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-card border border-border" />
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <span className="text-3xl mb-2">🏆</span>
          <p className="text-sm font-bold text-foreground">No Champions Yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Play live rounds to claim the #1 spot!</p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 gap-2 pt-4 items-end text-center">
            {/* 2nd Place */}
            {top2 && (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised border-2 border-slate-400 dark:border-slate-500 text-xl font-black text-foreground shadow-md">
                  🥈
                </div>
                <p className="mt-1 text-xs font-black text-foreground truncate max-w-[80px]">
                  {top2.playerName}
                </p>
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  {top2.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-16 w-full rounded-t-xl bg-surface-raised border border-border flex items-center justify-center font-black text-muted-foreground text-sm">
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
                <p className="mt-1 text-xs font-black text-amber-600 dark:text-amber-300 truncate max-w-[90px]">
                  {top1.playerName}
                </p>
                <p className="text-[11px] font-black text-amber-600 dark:text-amber-400">
                  {top1.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-24 w-full rounded-t-xl bg-gradient-to-t from-amber-500/20 to-amber-500/10 border-t-2 border-amber-500/40 border-x border-border flex items-center justify-center font-black text-amber-700 dark:text-amber-300 text-lg">
                  #1
                </div>
              </div>
            )}

            {/* 3rd Place */}
            {top3 && (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised border-2 border-amber-700 text-xl font-black text-amber-600 shadow-md">
                  🥉
                </div>
                <p className="mt-1 text-xs font-black text-foreground truncate max-w-[80px]">
                  {top3.playerName}
                </p>
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  {top3.totalPrizeWon.toLocaleString()} {CURRENCY}
                </p>
                <div className="mt-2 h-12 w-full rounded-t-xl bg-surface-raised border border-border flex items-center justify-center font-black text-muted-foreground text-sm">
                  #3
                </div>
              </div>
            )}
          </div>

          {/* Ranks 4+ Table */}
          {rest.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-border bg-card p-3">
              {rest.map((champ) => (
                <div
                  key={champ.userId}
                  className="flex items-center justify-between rounded-xl bg-surface-raised p-2.5 text-xs border border-border/50"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-5 text-center font-black text-muted-foreground">
                      #{champ.rank}
                    </span>
                    <div>
                      <p className="font-bold text-foreground">{champ.playerName}</p>
                      <p className="text-[10px] text-muted-foreground">{champ.totalWins} wins</p>
                    </div>
                  </div>

                  <p className="font-bold text-amber-600 dark:text-amber-400">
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
        <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-border bg-card/95 p-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-md items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-700 dark:bg-amber-500 font-black text-white dark:text-slate-950">
                #{data.myRank.rank}
              </span>
              <div>
                <p className="font-bold text-foreground">My Rank</p>
                <p className="text-[10px] text-muted-foreground">{data.myRank.totalWins} wins</p>
              </div>
            </div>

            <p className="font-black text-amber-600 dark:text-amber-400">
              {data.myRank.totalPrizeWon.toLocaleString()} {CURRENCY}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
