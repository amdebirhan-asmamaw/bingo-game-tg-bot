"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Ticket, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import { historyApi, type AttendedGameEntry } from "@/features/history/history.api";
import { GameHistoryDetailModal } from "@/features/history/components/game-history-detail-modal";
import { getLocalizedRuleName } from "@/features/games/patterns/game-rule-catalog";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { ErrorState } from "@/components/shared/error-state";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";

export default function GameHistoryPage() {
  const t = useTranslations();
  const locale = useLocale();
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
        subtitle={t("historySubtitle")}
        fallbackHref="/profile"
        rightSlot={
          isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                void refetch();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground hover:border-amber-500/40"
              aria-label={t("refresh")}
            >
              <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} aria-hidden="true" />
            </button>
          ) : undefined
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">{t("historySignInPrompt")}</p>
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
        <ErrorState
          title={t("historyLoadError")}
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
          <Ticket className="mx-auto mb-2 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-bold text-foreground">{t("historyEmptyTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("historyEmptySubtitle")}</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const ruleDisplay = entry.gameRuleKey
              ? getLocalizedRuleName(entry.gameRuleKey, locale, entry.gameRuleName ?? undefined)
              : entry.gameRuleName;
            return (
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
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border",
                      entry.hasWinningCartela
                        ? "border-amber-500/40 bg-amber-500/20 text-amber-500"
                        : "border-border bg-surface-raised text-muted-foreground",
                    )}
                  >
                    {entry.hasWinningCartela ? (
                      <Trophy className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Ticket className="h-5 w-5" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-black text-foreground tabular-nums">
                        {entry.slotName} · #{entry.playCode}
                      </p>
                      {entry.hasWinningCartela && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-600 dark:text-amber-400">
                          {t("historyWonBadge")}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {new Date(entry.finishedAt).toLocaleString()} ·{" "}
                      {t("historyCartelaCount", { count: entry.myCartelas.length })}
                      {ruleDisplay ? ` · ${ruleDisplay}` : ""}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 text-right pl-2">
                  <p className="text-sm font-black text-amber-600 dark:text-amber-400 tabular-nums">
                    {formatMoney(entry.prizeAmount) ?? `${entry.prizeAmount} ${CURRENCY}`}
                  </p>
                  <span className="text-[10px] font-bold text-purple-700 dark:text-amber-400">
                    {t("historyReplayAction")}
                  </span>
                </div>
              </button>
            );
          })}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                {t("previous")}
              </button>
              <span className="text-xs font-bold text-muted-foreground tabular-nums">
                {t("pageOf", { page, total: pagination.totalPages })}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-bold disabled:opacity-40"
              >
                {t("next")}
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
