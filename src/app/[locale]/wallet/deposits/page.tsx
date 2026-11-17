"use client";

import React from "react";
import { useTransactionsQuery } from "@/features/wallet";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { CURRENCY } from "@/lib/utils/money.util";

export default function DepositsHistoryPage() {
  const router = useRouter();
  const { data: transactions = [], isLoading } = useTransactionsQuery();

  useTelegramBackButton(() => {
    router.replace("/wallet");
  }, true);

  const deposits = transactions.filter((tx) => tx.type === "DEPOSIT");

  return (
    <div className="space-y-4 pb-20">
      <div>
        <h2 className="text-xl font-black text-foreground">Deposit History</h2>
        <p className="text-xs text-muted-foreground">All top-ups and verification statuses</p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-card border border-border" />
          ))}
        </div>
      ) : deposits.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <span className="text-3xl mb-2">📥</span>
          <p className="text-sm font-bold text-foreground">No Deposits Yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Your deposit receipts will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {deposits.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-3.5 shadow-sm"
            >
              <div>
                <p className="font-bold text-sm text-foreground">{tx.provider || "Telebirr"}</p>
                <p className="text-[10px] text-muted-foreground">
                  Ref: {tx.referenceNumber || "—"} · {new Date(tx.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="text-right">
                <p className="font-black text-emerald-600 dark:text-emerald-400 text-sm">
                  +{tx.amount.toLocaleString()} {CURRENCY}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                    tx.status === "COMPLETED"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                      : tx.status === "PENDING"
                        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                        : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20"
                  }`}
                >
                  {tx.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
