"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Ticket, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import { historyApi, type AttendedGameEntry } from "@/features/history/history.api";
import { GameHistoryDetailModal } from "@/features/history/components/game-history-detail-modal";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function GameHistoryPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [page, setPage] = useState(1);
  const [selectedEntry, setSelectedEntry] = useState<AttendedGameEntry | null>(null);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["history", "my-history", page],
    queryFn: () => historyApi.getMyHistory(page, 20),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const entries = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("gameHistory")}
        subtitle="Verified rounds you joined & ball replays"
        fallbackHref="/settings"
        rightSlot={
          isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                void refetch();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground hover:border-amber-500/40"
              aria-label="Refresh history"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          ) : undefined
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">{t("signInToViewHistory")}</p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            {t("signIn")}
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }, (_, i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-3xl border border-rose-500/30 bg-rose-500/10 p-6 text-center">
          <p className="text-sm font-bold text-rose-500">{t("walletFlow.historyRefresh")}</p>
          <button
            type="button"
            onClick={() => void refetch()}
            className="mt-3 rounded-xl bg-card px-4 py-2 text-xs font-bold text-foreground border border-border"
          >
            {t("retry")}
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <Ticket className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-bold text-foreground">{t("noGamesPlayedYet")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("noGamesPlayedBody")}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => {
                haptics.selection();
                setSelectedEntry(entry);
              }}
              className="flex w-full items-center justify-between rounded-2xl border border-border bg-card p-3.5 text-left shadow-sm transition hover:border-amber-500/40 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                    entry.hasWinningCartela
                      ? "border-amber-500/40 bg-amber-500/20 text-amber-500"
                      : "border-border bg-surface-raised text-muted-foreground"
                  }`}
                >
                  {entry.hasWinningCartela ? (
                    <Trophy className="h-5 w-5" />
                  ) : (
                    <Ticket className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-sm font-black text-foreground tabular-nums">
                      {entry.slotName} · #{entry.playCode}
                    </p>
                    {entry.hasWinningCartela && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-600 dark:text-amber-400">
                        WON
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                    {new Date(entry.finishedAt).toLocaleString()} · {entry.myCartelas.length}{" "}
                    {entry.myCartelas.length === 1 ? "Cartela" : "Cartelas"}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right pl-2">
                <p className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums">
                  {entry.prizeAmount.toLocaleString()} {CURRENCY}
                </p>
                <span className="text-[10px] font-bold text-purple-700 dark:text-amber-400">
                  Replay →
                </span>
              </div>
            </button>
          ))}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs font-bold text-muted-foreground tabular-nums">
                Page {page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      <GameHistoryDetailModal
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
