"use client";

import React from "react";
import { useTransactionsQuery } from "@/features/wallet";
import { useRouter } from "@/i18n/navigation";
import { useTelegramBackButton } from "@/lib/telegram/telegram-sdk";
import { CURRENCY } from "@/lib/utils/money.util";

export default function WithdrawalsHistoryPage() {
  const router = useRouter();
  const { data: transactions = [], isLoading } = useTransactionsQuery();

  useTelegramBackButton(() => {
    router.replace("/wallet");
  }, true);

  const withdrawals = transactions.filter(
    (tx) =>
      tx.type === "WITHDRAW_REQUEST" ||
      tx.type === "WITHDRAW_PAID" ||
      tx.type === "WITHDRAW_REFUND"
  );

  return (
    <div className="space-y-4 pb-20">
      <div>
        <h2 className="text-xl font-black text-white">Withdrawal History</h2>
        <p className="text-xs text-slate-400">All payout requests and transfer statuses</p>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-900 border border-slate-800" />
          ))}
        </div>
      ) : withdrawals.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/40 p-8 text-center">
          <span className="text-3xl mb-2">📤</span>
          <p className="text-sm font-bold text-slate-300">No Withdrawals Yet</p>
          <p className="mt-1 text-xs text-slate-500">Your requested payouts will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {withdrawals.map((tx) => (
            <div
              key={tx.id}
              className="flex items-center justify-between rounded-2xl border border-slate-800/80 bg-slate-900/80 p-3.5"
            >
              <div>
                <p className="font-bold text-sm text-white">{tx.provider || "Payout"}</p>
                <p className="text-[10px] text-slate-400">
                  {new Date(tx.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="text-right">
                <p className="font-black text-white text-sm">
                  -{tx.amount.toLocaleString()} {CURRENCY}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                    tx.status === "PENDING"
                      ? "bg-amber-500/10 text-amber-400"
                      : tx.status === "REJECTED"
                        ? "bg-rose-500/10 text-rose-400"
                        : "bg-emerald-500/10 text-emerald-400"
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
  );
}
