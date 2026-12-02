"use client";

import React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  History,
  Receipt,
  Send,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth/use-auth";
import {
  BalanceCard,
  useTransactionsQuery,
} from "@/features/wallet";
import { haptics } from "@/lib/telegram/haptics";
import { formatEtb } from "@/lib/utils/money.util";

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
  const { isAuthenticated, isLoading: isAuthLoading, openAuthModal } = useAuth();
  const { data: txData, isLoading: isTxLoading } = useTransactionsQuery(1, 5);

  const transactions = txData?.items ?? [];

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
        <div className="relative space-y-4 overflow-hidden rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-purple-700/10 text-purple-700 dark:bg-amber-500/10 dark:text-amber-400">
            <Wallet className="h-8 w-8" />
          </div>

          <div>
            <h2 className="text-xl font-black text-foreground">{tw("walletGuestTitle")}</h2>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {tw("walletGuestMessage")}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <span className="rounded-full border border-border bg-surface-raised px-3 py-1 text-[11px] font-bold text-foreground">
              Telebirr
            </span>
            <span className="rounded-full border border-border bg-surface-raised px-3 py-1 text-[11px] font-bold text-foreground">
              CBE Bank
            </span>
            <span className="rounded-full border border-border bg-surface-raised px-3 py-1 text-[11px] font-bold text-foreground">
              Awash & BOA
            </span>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("login");
              }}
              className="w-full rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg transition hover:bg-purple-600 active:scale-95 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
            >
              {tw("walletGuestSignIn")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <BalanceCard />

      {/* History Quick Navigation Grid */}
      <div className="grid grid-cols-3 gap-2">
        <Link
          href="/wallet/deposits"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <ArrowDownLeft className="h-4 w-4" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("deposits")}</span>
        </Link>

        <Link
          href="/wallet/withdrawals"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
            <ArrowUpRight className="h-4 w-4" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("withdrawals")}</span>
        </Link>

        <Link
          href="/wallet/transactions"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center shadow-sm transition hover:border-amber-500/40"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-700/15 text-purple-700 dark:bg-amber-500/15 dark:text-amber-400">
            <History className="h-4 w-4" />
          </div>
          <span className="text-[11px] font-bold text-foreground">{t("transactions")}</span>
        </Link>
      </div>

      {/* Recent Ledger Activity */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary dark:text-gold" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {tw("recentActivity")}
            </h3>
          </div>
          <Link
            href="/wallet/transactions"
            onClick={() => haptics.selection()}
            className="flex items-center gap-0.5 text-[11px] font-bold text-primary dark:text-gold"
          >
            <span>{tw("seeAll")}</span>
            <ChevronRight className="h-3.5 w-3.5" />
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
            <Send className="mx-auto h-6 w-6 text-muted-foreground" />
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
              const label = KNOWN_TX_TYPES.has(tx.type) ? tw(`txType${tx.type}`) : tw("txTypeOther");

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-foreground">
                      {label}
                    </p>
                    <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                      {tx.description ? `${tx.description} · ` : ""}
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 pl-2 text-xs font-black tabular-nums ${
                      isCredit
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-foreground"
                    }`}
                  >
                    {isCredit ? "+" : "−"}
                    {formatEtb(Math.abs(tx.amount))}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
