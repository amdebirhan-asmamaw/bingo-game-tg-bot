"use client";

import React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  History,
  Receipt,
  RefreshCw,
  Send,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/auth-context";
import { BalanceCard, useTransactionsQuery, walletKeys } from "@/features/wallet";
import { WalletGuestGate } from "@/features/wallet/components/wallet-guest-gate";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";

const CREDIT_TYPES = new Set([
  "DEPOSIT",
  "PRIZE_WIN",
  "REFUND",
  "WITHDRAW_REFUND",
  "REGISTRATION_CASHBACK",
]);

const KNOWN_TX_TYPES = new Set([
  "DEPOSIT",
  "WITHDRAW_REQUEST",
  "WITHDRAW_PAID",
  "WITHDRAW_REFUND",
  "GAME_ENTRY",
  "PRIZE_WIN",
  "REFUND",
  "ADMIN_ADJUSTMENT",
  "REGISTRATION_CASHBACK",
]);

export default function WalletOverviewPage() {
  const t = useTranslations();
  const tw = useTranslations("walletFlow");
  const queryClient = useQueryClient();
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const {
    data: txData,
    isLoading: isTxLoading,
    isFetching: isTxFetching,
    refetch: refetchTx,
  } = useTransactionsQuery(1, 5);

  const transactions = txData?.items ?? [];

  const handleRefreshAll = () => {
    haptics.selection();
    void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    void refetchTx();
  };

  if (isAuthLoading) {
    return (
      <div className="space-y-4 pb-20 animate-pulse">
        <div className="h-52 rounded-3xl border border-border bg-card" />
        <div className="h-28 rounded-3xl border border-border bg-card" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-4 pb-20">
        <WalletGuestGate />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between px-1">
        <h1 className="text-base font-black text-foreground">{t("wallet")}</h1>
        <button
          type="button"
          onClick={handleRefreshAll}
          aria-label={tw("historyRefresh")}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-card text-foreground transition hover:border-amber-500/40"
        >
          <RefreshCw
            className={cn("h-4 w-4", isTxFetching && "animate-spin")}
            aria-hidden="true"
          />
        </button>
      </div>

      <BalanceCard />

      {/* History Quick Navigation Grid */}
      <div className="grid grid-cols-3 gap-2">
        <Link
          href="/wallet/deposits"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("deposits")}</span>
        </Link>

        <Link
          href="/wallet/withdrawals"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("withdrawals")}</span>
        </Link>

        <Link
          href="/wallet/transactions"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-700/15 text-purple-700 dark:bg-amber-500/15 dark:text-amber-400">
            <History className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("transactions")}</span>
        </Link>
      </div>

      {/* Recent Ledger Activity */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {tw("recentActivityTitle")}
            </h3>
          </div>
          <Link
            href="/wallet/transactions"
            onClick={() => haptics.selection()}
            className="flex items-center gap-0.5 text-[11px] font-bold text-primary dark:text-gold"
          >
            <span>{tw("seeAll")}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {isTxLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-2xl border border-border bg-surface-raised"
              />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface-raised p-6 text-center">
            <Send className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-xs font-bold text-foreground">{tw("txHistoryEmpty")}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {tw("txHistoryEmptyMessage")}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.map((tx) => {
              const isCredit =
                tx.balanceBefore !== undefined &&
                tx.balanceAfter !== undefined &&
                tx.balanceAfter !== tx.balanceBefore
                  ? tx.balanceAfter > tx.balanceBefore
                  : CREDIT_TYPES.has(tx.type) ||
                    (tx.type === "ADMIN_ADJUSTMENT" && tx.amount >= 0);
              const label = KNOWN_TX_TYPES.has(tx.type)
                ? tw(`txType${tx.type}`)
                : tw("txTypeOther");

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-surface-raised px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-foreground">{label}</p>
                    <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                    {tx.type === "WITHDRAW_REQUEST" ? (
                      <p className="truncate text-[10px] text-amber-600 dark:text-amber-400">
                        {tw("txWithdrawRequestLockedNote")}
                      </p>
                    ) : null}
                    {tx.description ? (
                      <p className="truncate text-[10px] text-muted-foreground">{tx.description}</p>
                    ) : null}
                  </div>
                  <div className="shrink-0 pl-2 text-right">
                    <span
                      className={cn(
                        "block text-xs font-black tabular-nums",
                        isCredit
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-foreground",
                      )}
                    >
                      {isCredit ? "+" : "−"}
                      {formatMoney(Math.abs(tx.amount)) ?? `${Math.abs(tx.amount)} ${CURRENCY}`}
                    </span>
                    {tx.balanceAfter !== undefined ? (
                      <span className="block text-[10px] tabular-nums text-muted-foreground">
                        {tw("txHistoryBalanceAfter", {
                          amount:
                            formatMoney(tx.balanceAfter)?.replace(` ${CURRENCY}`, "") ??
                            tx.balanceAfter.toLocaleString(),
                        })}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
