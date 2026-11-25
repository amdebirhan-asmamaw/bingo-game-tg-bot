"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  leaderboardApi,
  LEADERBOARD_PERIODS,
  type LeaderboardPeriod,
} from "@/features/leaderboard/leaderboard.api";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { ErrorState } from "@/components/shared/error-state";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";

const PERIOD_LABEL_KEYS: Record<LeaderboardPeriod, string> = {
  today: "leaderboardPeriodToday",
  week: "leaderboardPeriodWeek",
  last_week: "leaderboardPeriodLastWeek",
  last_30_days: "leaderboardPeriodLast30Days",
  all_time: "leaderboardPeriodAllTime",
};

function formatDateRange(start?: string | null, end?: string | null): string | null {
  if (!start && !end) return null;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };
  if (start && end) {
    const a = fmt(start);
    const b = fmt(end);
    return a === b ? a : `${a} – ${b}`;
  }
  return start ? fmt(start) : end ? fmt(end) : null;
}

export default function LeaderboardPage() {
  const t = useTranslations();
  const [period, setPeriod] = useState<LeaderboardPeriod>("week");

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["leaderboard", "champions", period],
    queryFn: () => leaderboardApi.getChampions(period),
    staleTime: 1000 * 60 * 2,
  });

  const entries = data?.entries ?? [];
  const top1 = entries.find((i) => i.rank === 1);
  const top2 = entries.find((i) => i.rank === 2);
  const top3 = entries.find((i) => i.rank === 3);
  const rest = entries.filter((i) => i.rank > 3);
  const dateRange = formatDateRange(data?.labelStart, data?.labelEnd);

  return (
    <div className="space-y-4 pb-28">
      {/* Header */}
      <SubpageHeader
        title={t("leaderboardTitle")}
        subtitle={t("leaderboardSubtitle")}
        fallbackHref="/profile"
        rightSlot={
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              void refetch();
            }}
            aria-label={t("refresh")}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground hover:border-amber-500/40"
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} aria-hidden="true" />
          </button>
        }
      />

      {/* 5 Period Chips (horizontal scroll) */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {LEADERBOARD_PERIODS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              haptics.selection();
              setPeriod(tab);
            }}
            className={cn(
              "whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition",
              period === tab
                ? "border-amber-500/60 bg-purple-700 text-white shadow-sm font-black dark:bg-amber-500 dark:text-slate-950"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {t(PERIOD_LABEL_KEYS[tab])}
          </button>
        ))}
      </div>

      {dateRange ? (
        <p className="px-1 text-[11px] font-semibold text-muted-foreground tabular-nums">
          {dateRange}
        </p>
      ) : null}

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-card border border-border" />
      ) : isError ? (
        <ErrorState
          title={t("leaderboardLoadError")}
          action={
            <button
              type="button"
              onClick={() => void refetch()}
              className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
            >
              {t("retry")}
            </button>
          }
        />
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <Trophy className="mx-auto mb-2 h-8 w-8 text-amber-500" aria-hidden="true" />
          <p className="text-sm font-bold text-foreground">{t("leaderboardEmptyTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("leaderboardEmptySubtitle")}</p>
        </div>
      ) : (
        <>
          {/* Top 3 Podium (fixed 3-column grid so #1 always stays centered) */}
          <div className="grid grid-cols-3 gap-2 pt-4 items-end text-center">
            {/* 2nd Place (or spacer) */}
            {top2 ? (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised border-2 border-slate-400 dark:border-slate-500 text-xl font-black text-foreground shadow-md">
                  🥈
                </div>
                <p className="mt-1 text-xs font-black text-foreground truncate max-w-[90px]">
                  {top2.displayName}
                </p>
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {t("leaderboardCartelaWins", { count: top2.cartelaWins })}
                </p>
                <div className="mt-2 h-16 w-full rounded-t-xl bg-surface-raised border border-border flex items-center justify-center font-black text-muted-foreground text-sm">
                  #2
                </div>
              </div>
            ) : (
              <div />
            )}

            {/* 1st Place */}
            {top1 ? (
              <div className="flex flex-col items-center -mt-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 border-2 border-amber-300 text-3xl font-black text-slate-950 shadow-xl shadow-amber-500/30">
                  👑
                </div>
                <p className="mt-1 text-xs font-black text-amber-600 dark:text-amber-300 truncate max-w-[96px]">
                  {top1.displayName}
                </p>
                <p className="text-[11px] font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {t("leaderboardCartelaWins", { count: top1.cartelaWins })}
                </p>
                <div className="mt-2 h-24 w-full rounded-t-xl bg-gradient-to-t from-amber-500/20 to-amber-500/10 border-t-2 border-amber-500/40 border-x border-border flex items-center justify-center font-black text-amber-700 dark:text-amber-300 text-lg">
                  #1
                </div>
              </div>
            ) : (
              <div />
            )}

            {/* 3rd Place (or spacer) */}
            {top3 ? (
              <div className="flex flex-col items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-raised border-2 border-amber-700 text-xl font-black text-amber-600 shadow-md">
                  🥉
                </div>
                <p className="mt-1 text-xs font-black text-foreground truncate max-w-[90px]">
                  {top3.displayName}
                </p>
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {t("leaderboardCartelaWins", { count: top3.cartelaWins })}
                </p>
                <div className="mt-2 h-12 w-full rounded-t-xl bg-surface-raised border border-border flex items-center justify-center font-black text-muted-foreground text-sm">
                  #3
                </div>
              </div>
            ) : (
              <div />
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
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 shrink-0 text-center font-black text-muted-foreground tabular-nums">
                      #{champ.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-foreground">{champ.displayName}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {t("leaderboardGamesWon", { count: champ.gamesWon })}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 pl-2 font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {t("leaderboardCartelaWins", { count: champ.cartelaWins })}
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
              <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-purple-700 px-1.5 font-black text-white tabular-nums dark:bg-amber-500 dark:text-slate-950">
                #{data.me.rank}
              </span>
              <div>
                <p className="font-bold text-foreground">{t("leaderboardMyRank")}</p>
                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {t("leaderboardGamesWon", { count: data.me.gamesWon })}
                </p>
              </div>
            </div>

            <p className="font-black text-amber-600 dark:text-amber-400 tabular-nums">
              {t("leaderboardCartelaWins", { count: data.me.cartelaWins })}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
