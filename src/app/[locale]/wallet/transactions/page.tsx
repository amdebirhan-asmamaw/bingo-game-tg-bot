"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Receipt, RefreshCw, Sparkles, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth";
import { useTransactionsQuery } from "@/features/wallet";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

type FilterType = "ALL" | "DEPOSIT" | "WITHDRAWAL" | "PRIZE" | "GAME_ENTRY" | "BONUS";

export default function TransactionsLedgerPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [page, setPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState<FilterType>("ALL");

  const { data, isLoading, isFetching, refetch } = useTransactionsQuery(page, 25);
  const transactions = useMemo(() => data?.items ?? [], [data?.items]);
  const pagination = data?.pagination;

  const filteredTransactions = useMemo(() => {
    if (activeFilter === "ALL") return transactions;
    if (activeFilter === "WITHDRAWAL") {
      return transactions.filter((tx) => tx.type.startsWith("WITHDRAW"));
    }
    if (activeFilter === "PRIZE") {
      return transactions.filter((tx) => tx.type === "PRIZE_WIN");
    }
    if (activeFilter === "BONUS") {
      return transactions.filter(
        (tx) => tx.type === "BONUS" || tx.type === "REGISTRATION_CASHBACK",
      );
    }
    return transactions.filter((tx) => tx.type === activeFilter);
  }, [transactions, activeFilter]);

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("transactions")}
        subtitle="Complete wallet ledger & balance history"
        fallbackHref="/wallet"
        rightSlot={
          isAuthenticated ? (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                void refetch();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground"
              aria-label="Refresh ledger"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          ) : undefined
        }
      />

      {/* Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs scrollbar-none">
        {(
          [
            { id: "ALL", label: "All" },
            { id: "DEPOSIT", label: "Deposits" },
            { id: "WITHDRAWAL", label: "Withdrawals" },
            { id: "PRIZE", label: "Prizes" },
            { id: "GAME_ENTRY", label: "Entries" },
            { id: "BONUS", label: "Cashback" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              haptics.selection();
              setActiveFilter(tab.id);
            }}
            className={`whitespace-nowrap rounded-xl px-3 py-1.5 font-bold transition ${
              activeFilter === tab.id
                ? "bg-purple-700 font-black text-white shadow-sm dark:bg-amber-500 dark:text-slate-950"
                : "border border-border bg-surface-raised text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">Sign in to view transactions</p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            Sign In
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : filteredTransactions.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <Receipt className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-bold text-foreground">No Transactions Found</p>
          <p className="mt-1 text-xs text-muted-foreground">
            No records match the selected filter on this page.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredTransactions.map((tx) => {
            const isCredit =
              tx.type === "DEPOSIT" ||
              tx.type === "PRIZE_WIN" ||
              tx.type === "REGISTRATION_CASHBACK" ||
              tx.type === "REFUND" ||
              tx.type === "BONUS" ||
              tx.type === "WITHDRAW_REFUND";

            const Icon =
              tx.type === "DEPOSIT"
                ? ArrowDownLeft
                : tx.type.startsWith("WITHDRAW")
                  ? ArrowUpRight
                  : tx.type === "PRIZE_WIN" || tx.type === "REGISTRATION_CASHBACK"
                    ? Sparkles
                    : Ticket;

            return (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border ${
                      isCredit
                        ? "bg-emerald-500/10 text-emerald-500"
                        : "bg-surface-raised text-muted-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold capitalize text-foreground">
                      {tx.type.replaceAll("_", " ").toLowerCase()}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {tx.referenceNumber ? `#${tx.referenceNumber} · ` : ""}
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 pl-2 text-right">
                  <p
                    className={`text-sm font-black tabular-nums ${
                      isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                    }`}
                  >
                    {isCredit ? "+" : "-"}
                    {Math.abs(tx.amount).toLocaleString()} {CURRENCY}
                  </p>
                  {tx.balanceAfter !== undefined && (
                    <p className="text-[9px] text-muted-foreground tabular-nums">
                      Bal: {tx.balanceAfter.toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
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
    </div>
  );
}
