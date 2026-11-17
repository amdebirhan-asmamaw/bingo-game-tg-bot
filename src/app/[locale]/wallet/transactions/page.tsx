"use client";

import React, { useState, useMemo } from "react";
import { useTransactionsQuery } from "@/features/wallet";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

type FilterType = "ALL" | "DEPOSIT" | "WITHDRAWAL" | "PRIZE" | "GAME_ENTRY";

export default function TransactionsLedgerPage() {
  const router = useRouter();
  const { data: transactions = [], isLoading, refetch } = useTransactionsQuery();

  useTelegramBackButton(() => {
    router.replace("/wallet");
  }, true);

  const [activeFilter, setActiveFilter] = useState<FilterType>("ALL");

  const filteredTransactions = useMemo(() => {
    if (activeFilter === "ALL") return transactions;
    if (activeFilter === "WITHDRAWAL") {
      return transactions.filter(
        (tx) =>
          tx.type === "WITHDRAW_REQUEST" ||
          tx.type === "WITHDRAW_PAID" ||
          tx.type === "WITHDRAW_REFUND"
      );
    }
    if (activeFilter === "PRIZE") {
      return transactions.filter((tx) => tx.type === "PRIZE_WIN");
    }
    return transactions.filter((tx) => tx.type === activeFilter);
  }, [transactions, activeFilter]);

  return (
    <div className="space-y-4 pb-20">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-foreground">Transactions Ledger</h2>
          <p className="text-xs text-muted-foreground">Complete record of deposits, entries & wins</p>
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

      {/* Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
        {(
          [
            { id: "ALL", label: "All" },
            { id: "DEPOSIT", label: "Deposits" },
            { id: "WITHDRAWAL", label: "Withdrawals" },
            { id: "PRIZE", label: "Prizes" },
            { id: "GAME_ENTRY", label: "Entry Fees" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptics.selection();
              setActiveFilter(tab.id as FilterType);
            }}
            className={`rounded-xl px-3 py-1.5 font-bold transition whitespace-nowrap ${
              activeFilter === tab.id
                ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                : "border border-border bg-surface-raised text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Transactions List */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-card border border-border" />
          ))}
        </div>
      ) : filteredTransactions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <span className="text-3xl mb-2">📜</span>
          <p className="text-sm font-bold text-foreground">No Transactions Found</p>
          <p className="mt-1 text-xs text-muted-foreground">No records matching the selected filter.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTransactions.map((tx) => {
            const isCredit =
              tx.type === "DEPOSIT" ||
              tx.type === "PRIZE_WIN" ||
              tx.type === "REGISTRATION_CASHBACK" ||
              tx.type === "REFUND";
            const icon =
              tx.type === "DEPOSIT"
                ? "📥"
                : tx.type === "WITHDRAW_REQUEST" || tx.type === "WITHDRAW_PAID"
                  ? "📤"
                  : tx.type === "PRIZE_WIN"
                    ? "🏆"
                    : "🎟️";

            return (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-raised border border-border text-xl">
                    {icon}
                  </div>
                  <div>
                    <p className="font-black text-sm text-foreground capitalize">
                      {tx.type.replace("_", " ").toLowerCase()}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {tx.referenceNumber ? `#${tx.referenceNumber} · ` : ""}
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className={`font-black text-sm ${isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"}`}>
                    {isCredit ? "+" : "-"}
                    {tx.amount.toLocaleString()} {CURRENCY}
                  </p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                      tx.status === "PENDING"
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                        : tx.status === "REJECTED"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                          : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                    }`}
                  >
                    {tx.status || "COMPLETED"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
