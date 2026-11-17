"use client";

import React from "react";
import { useWalletQuery, useTransactionsQuery } from "@/features/wallet";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function WalletOverviewPage() {
  const t = useTranslations();
  const { data: wallet, isLoading } = useWalletQuery();
  const { data: transactions = [] } = useTransactionsQuery();

  const balance = wallet?.balance ?? 0;
  const lockedBalance = wallet?.lockedBalance ?? 0;
  const bonusCartelas = wallet?.bonusCartelas ?? 0;

  return (
    <div className="space-y-4 pb-20">
      {/* Wallet Balance Hero Card */}
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors">
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
          <span>{t("balance")}</span>
          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Verified Payouts
          </span>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-3xl font-black tracking-tight text-foreground">
            {isLoading ? "..." : balance.toLocaleString()}
          </span>
          <span className="text-sm font-bold text-amber-600 dark:text-amber-400">{CURRENCY}</span>
        </div>

        {/* Balance Breakdown Strip */}
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border/80 pt-3 text-xs">
          <div>
            <span className="text-[10px] text-muted-foreground font-medium">In-Game Hold</span>
            <p className="font-bold text-foreground">
              {lockedBalance.toLocaleString()} {CURRENCY}
            </p>
          </div>
          <div>
            <span className="text-[10px] text-muted-foreground font-medium">{t("bonusCartelas")}</span>
            <p className="font-bold text-amber-600 dark:text-amber-400">🎁 {bonusCartelas} Free Cards</p>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Link
            href="/wallet/deposit"
            onClick={() => haptics.selection()}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
          >
            <span>➕</span>
            <span>{t("deposit")}</span>
          </Link>
          <Link
            href="/wallet/withdraw"
            onClick={() => haptics.selection()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-black text-foreground transition hover:border-amber-500/40 active:scale-95"
          >
            <span>⬇️</span>
            <span>{t("withdraw")}</span>
          </Link>
        </div>
      </div>

      {/* Sub-Navigation Quick Grid */}
      <div className="grid grid-cols-3 gap-2">
        <Link
          href="/wallet/transactions"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center transition hover:border-amber-500/40 active:scale-95"
        >
          <span className="text-xl">📜</span>
          <span className="text-[11px] font-bold text-foreground">Ledger</span>
        </Link>
        <Link
          href="/wallet/deposits"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center transition hover:border-amber-500/40 active:scale-95"
        >
          <span className="text-xl">📥</span>
          <span className="text-[11px] font-bold text-foreground">Deposits</span>
        </Link>
        <Link
          href="/wallet/withdrawals"
          onClick={() => haptics.selection()}
          className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card p-3 text-center transition hover:border-amber-500/40 active:scale-95"
        >
          <span className="text-xl">📤</span>
          <span className="text-[11px] font-bold text-foreground">Payouts</span>
        </Link>
      </div>

      {/* Recent Activity Preview */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-colors">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Recent Activity
          </h3>
          <Link
            href="/wallet/transactions"
            className="text-[11px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
          >
            View All →
          </Link>
        </div>

        {transactions.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted-foreground">
            No transactions yet. Deposit or play to see activity!
          </div>
        ) : (
          <div className="space-y-2">
            {transactions.slice(0, 4).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-xl bg-surface-raised p-2.5 text-xs border border-border/50"
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">
                    {tx.type === "DEPOSIT"
                      ? "📥"
                      : tx.type.startsWith("WITHDRAW")
                        ? "📤"
                        : tx.type === "PRIZE_WIN"
                          ? "🏆"
                          : "🎮"}
                  </span>
                  <div>
                    <p className="font-bold text-foreground capitalize">
                      {tx.type.replace("_", " ").toLowerCase()}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p
                    className={`font-black ${
                      tx.type === "DEPOSIT" || tx.type === "PRIZE_WIN"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-foreground"
                    }`}
                  >
                    {tx.type === "DEPOSIT" || tx.type === "PRIZE_WIN" ? "+" : "-"}
                    {tx.amount.toLocaleString()} {CURRENCY}
                  </p>
                  <span
                    className={`text-[9px] font-bold uppercase ${
                      tx.status === "PENDING"
                        ? "text-amber-600 dark:text-amber-400"
                        : tx.status === "REJECTED"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {tx.status || "COMPLETED"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
