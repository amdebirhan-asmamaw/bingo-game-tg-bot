"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { leaderboardApi, type LeaderboardPeriod } from "@/features/leaderboard/leaderboard.api";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";

const PERIOD_TABS: ReadonlyArray<{ id: LeaderboardPeriod; labelKey: string }> = [
  { id: "TODAY", labelKey: "periodToday" },
  { id: "WEEK", labelKey: "periodThisWeek" },
  { id: "LAST_WEEK", labelKey: "periodLastWeek" },
  { id: "LAST_30_DAYS", labelKey: "periodLast30Days" },
  { id: "ALL_TIME", labelKey: "periodAllTime" },
];

export default function LeaderboardPage() {
  const t = useTranslations();
  const [period, setPeriod] = useState<LeaderboardPeriod>("TODAY");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["leaderboard", "champions", period],
    queryFn: () => leaderboardApi.getChampions(period),
    staleTime: 1000 * 60 * 2,
  });

  const entries = data?.entries ?? [];
  const top1 = entries.find((i) => i.rank === 1);
  const top2 = entries.find((i) => i.rank === 2);
  const top3 = entries.find((i) => i.rank === 3);
  const rest = entries.filter((i) => i.rank > 3);

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("leaderboard")}
        subtitle={
          data?.labelStart && data?.labelEnd
            ? `${data.labelStart} – ${data.labelEnd}`
            : t("leaderboardSubtitle")
        }
        fallbackHref="/settings"
      />

      {/* Period Chips */}
      <div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-1 text-xs font-bold">
        {PERIOD_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptics.selection();
              setPeriod(tab.id);
            }}
            className={`shrink-0 flex-1 whitespace-nowrap rounded-lg px-2.5 py-1.5 transition ${
              period === tab.id
                ? "bg-purple-700 font-black text-white shadow-sm dark:bg-amber-500 dark:text-slate-950"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t(tab.labelKey)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl border border-border bg-card" />
      ) : isError ? (
        <div className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm font-bold text-rose-500">{t("leaderboard")}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-foreground"
          >
            {t("retry")}
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <span className="mb-2 inline-block text-3xl">🏆</span>
          <p className="text-sm font-bold text-foreground">{t("noChampionsYet")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("noChampionsBody")}</p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium */}
          <div className="grid grid-cols-3 items-end gap-2 pt-4 text-center">
            {/* 2nd Place */}
            <div>
              {top2 && (
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-slate-400 bg-surface-raised text-xl font-black text-foreground shadow-md dark:border-slate-500">
                    🥈
                  </div>
                  <p className="mt-1 max-w-[85px] truncate text-xs font-black text-foreground">
                    {top2.displayName}
                  </p>
                  <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    {t("winsShort", { count: top2.cartelaWins })}
                  </p>
                  <div className="mt-2 flex h-16 w-full items-center justify-center rounded-t-xl border border-border bg-surface-raised text-sm font-black text-muted-foreground">
                    #2
                  </div>
                </div>
              )}
            </div>

            {/* 1st Place */}
            <div>
              {top1 && (
                <div className="-mt-4 flex flex-col items-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl border-2 border-amber-300 bg-gradient-to-tr from-amber-500 to-yellow-300 text-3xl font-black text-slate-950 shadow-xl shadow-amber-500/30">
                    👑
                  </div>
                  <p className="mt-1 max-w-[95px] truncate text-xs font-black text-amber-600 dark:text-amber-300">
                    {top1.displayName}
                  </p>
                  <p className="text-[11px] font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {t("winsShort", { count: top1.cartelaWins })}
                  </p>
                  <div className="mt-2 flex h-24 w-full items-center justify-center rounded-t-xl border-x border-t-2 border-border border-t-amber-500/40 bg-gradient-to-t from-amber-500/20 to-amber-500/10 text-lg font-black text-amber-700 dark:text-amber-300">
                    #1
                  </div>
                </div>
              )}
            </div>

            {/* 3rd Place */}
            <div>
              {top3 && (
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-amber-700 bg-surface-raised text-xl font-black text-amber-600 shadow-md">
                    🥉
                  </div>
                  <p className="mt-1 max-w-[85px] truncate text-xs font-black text-foreground">
                    {top3.displayName}
                  </p>
                  <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    {t("winsShort", { count: top3.cartelaWins })}
                  </p>
                  <div className="mt-2 flex h-12 w-full items-center justify-center rounded-t-xl border border-border bg-surface-raised text-sm font-black text-muted-foreground">
                    #3
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Ranks 4+ Table */}
          {rest.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-border bg-card p-3">
              {rest.map((champ) => (
                <div
                  key={champ.userId}
                  className="flex items-center justify-between rounded-xl border border-border/50 bg-surface-raised p-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 text-center font-black text-muted-foreground tabular-nums">
                      #{champ.rank}
                    </span>
                    <div>
                      <p className="font-bold text-foreground">{champ.displayName}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {t("gamesWonCount", { count: champ.gamesWon })}
                      </p>
                    </div>
                  </div>

                  <p className="font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {t("cartelasCountLabel", { count: champ.cartelaWins })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Floating My Rank Banner */}
      {data?.me && (
        <div className="fixed bottom-16 left-0 right-0 z-40 border-t border-border bg-card/95 p-3 backdrop-blur-xl">
          <div className="mx-auto flex max-w-md items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-700 font-black text-white dark:bg-amber-500 dark:text-slate-950 tabular-nums">
                #{data.me.rank}
              </span>
              <div>
                <p className="font-bold text-foreground">{t("yourStanding")}</p>
                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {t("gamesWonCount", { count: data.me.gamesWon })}
                </p>
              </div>
            </div>

            <p className="font-black text-amber-600 dark:text-amber-400 tabular-nums">
              {t("cartelasCountLabel", { count: data.me.cartelaWins })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
