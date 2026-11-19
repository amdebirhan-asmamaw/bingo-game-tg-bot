"use client";

import React, { useState } from "react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth";
import { useMyWithdrawalsQuery } from "@/features/wallet";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function WithdrawalsHistoryPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, refetch } = useMyWithdrawalsQuery(page, 20);

  const withdrawals = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("withdrawals")}
        subtitle="Payout requests & settlement status"
        fallbackHref="/wallet"
        rightSlot={
          <div className="flex items-center gap-1.5">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  void refetch();
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-card text-foreground"
                aria-label="Refresh withdrawals"
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              </button>
            )}
            <Link
              href="/wallet/withdraw"
              onClick={() => haptics.selection()}
              className="rounded-xl bg-emerald-600 px-3 py-2 text-[11px] font-black text-white"
            >
              {t("withdraw")}
            </Link>
          </div>
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">Sign in to view payouts</p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="mt-4 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950"
          >
            Sign In
          </button>
        </div>
      ) : isLoading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : withdrawals.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <ArrowUpRight className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-bold text-foreground">No Withdrawals Yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Your cashout requests will appear here once submitted.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {withdrawals.map((wd) => {
            const statusUpper = (wd.status || "").toUpperCase();
            const statusClass =
              statusUpper === "PAID" || statusUpper === "APPROVED"
                ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                : statusUpper === "REJECTED"
                  ? "bg-rose-500/15 text-rose-500 border-rose-500/30"
                  : "bg-amber-500/15 text-amber-500 border-amber-500/30";

            const dest = wd.receiverPhone || wd.receiverAccount || "Account";

            return (
              <div
                key={wd.id}
                className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
                      <ArrowUpRight className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-foreground">
                        {wd.provider} Payout
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                        To: {dest}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-black text-foreground tabular-nums">
                      -{Number(wd.amount).toLocaleString()} {CURRENCY}
                    </p>
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${statusClass}`}
                    >
                      {wd.status}
                    </span>
                  </div>
                </div>

                {wd.rejectionReason && (
                  <p className="rounded-lg bg-rose-500/10 px-2.5 py-1 text-[10px] font-medium text-rose-500">
                    Reason: {wd.rejectionReason}
                  </p>
                )}

                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {new Date(wd.createdAt).toLocaleString()}
                </p>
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
