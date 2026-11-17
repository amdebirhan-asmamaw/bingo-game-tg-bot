"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { historyApi, AttendedGameEntry } from "@/features/history/history.api";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function GameHistoryPage() {
  const router = useRouter();

  useTelegramBackButton(() => {
    router.replace("/");
  }, true);

  const { data: entries = [], isLoading, refetch } = useQuery({
    queryKey: ["history", "attended"],
    queryFn: () => historyApi.getAttendedHistory(),
    staleTime: 1000 * 60 * 3,
  });

  const [selectedEntry, setSelectedEntry] = useState<AttendedGameEntry | null>(null);

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-foreground">Game History</h2>
          <p className="text-xs text-muted-foreground">Past rounds you joined and results</p>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            refetch();
          }}
          className="rounded-xl border border-border bg-surface-raised p-2 text-xs font-bold text-foreground hover:border-amber-500/40"
        >
          🔄 Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-card border border-border" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <span className="text-3xl mb-2">🎟️</span>
          <p className="text-sm font-bold text-foreground">No Games Played Yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Join a live round in the lobby to see your history!</p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.game.id}
              onClick={() => {
                haptics.selection();
                setSelectedEntry(entry);
              }}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 shadow-sm transition hover:border-amber-500/40 active:scale-98 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-black ${
                    entry.hasWinningCartela
                      ? "bg-amber-500/20 text-amber-500 border border-amber-500/40"
                      : "bg-surface-raised text-muted-foreground border border-border"
                  }`}
                >
                  {entry.hasWinningCartela ? "🏆" : "🎮"}
                </div>

                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="font-black text-sm text-foreground">
                      Game #{entry.game.gameNumber}
                    </p>
                    {entry.hasWinningCartela && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-amber-600 dark:text-amber-400">
                        WON!
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    {new Date(entry.game.finishedAt).toLocaleDateString()} ·{" "}
                    {entry.myCartelas.length}{" "}
                    {entry.myCartelas.length === 1 ? "Cartela" : "Cartelas"}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p className="font-black text-amber-600 dark:text-amber-400 text-sm">
                  {entry.game.prizeAmount.toLocaleString()} {CURRENCY}
                </p>
                <span className="text-[10px] text-purple-700 dark:text-amber-400 font-bold">Inspect Details →</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Game Detail & Replay Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div>
                <h3 className="text-base font-black text-foreground">Game #{selectedEntry.game.gameNumber} Details</h3>
                <p className="text-xs text-muted-foreground">
                  {new Date(selectedEntry.game.finishedAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="rounded-full bg-surface-raised p-1.5 text-muted-foreground hover:text-foreground border border-border"
              >
                ✕
              </button>
            </div>

            {/* Prize & Status summary */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-surface-raised p-3 text-xs border border-border">
              <div>
                <span className="text-muted-foreground">Prize Pool:</span>
                <p className="font-black text-amber-600 dark:text-amber-400 text-sm">
                  {selectedEntry.game.prizeAmount.toLocaleString()} {CURRENCY}
                </p>
              </div>
              <div>
                <span className="text-muted-foreground">My Outcome:</span>
                <p
                  className={`font-black text-sm ${
                    selectedEntry.hasWinningCartela ? "text-amber-600 dark:text-amber-400" : "text-foreground"
                  }`}
                >
                  {selectedEntry.hasWinningCartela ? "🎉 Winner!" : "Participated"}
                </p>
              </div>
            </div>

            {/* My Cartelas in this round */}
            <div className="mt-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                My Cartelas in this Round ({selectedEntry.myCartelas.length})
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedEntry.myCartelas.map((c) => (
                  <span
                    key={c.id}
                    className={`rounded-xl px-3 py-1.5 text-xs font-black border ${
                      c.isWinner
                        ? "border-amber-400 bg-amber-500/20 text-amber-700 dark:text-amber-300"
                        : "border-border bg-surface-raised text-foreground"
                    }`}
                  >
                    Card #{c.cartelaNumber} {c.isWinner ? "🏆 WINNER" : ""}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedEntry(null)}
              className="mt-6 w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
