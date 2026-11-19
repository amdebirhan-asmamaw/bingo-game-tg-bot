"use client";

import React, { useState } from "react";
import { ArrowDownLeft, Plus, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useAuth } from "@/features/auth";
import { useMyDepositsQuery } from "@/features/wallet";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export default function DepositsHistoryPage() {
  const t = useTranslations();
  const { isAuthenticated, openAuthModal } = useAuth();
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, refetch } = useMyDepositsQuery(page, 20);

  const deposits = data?.items ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("deposits")}
        subtitle="Telebirr, CBE & bank receipts"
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
                aria-label="Refresh deposits"
              >
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              </button>
            )}
            <Link
              href="/wallet/deposit"
              onClick={() => haptics.selection()}
              className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-[11px] font-black text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t("deposit")}</span>
            </Link>
          </div>
        }
      />

      {!isAuthenticated ? (
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <p className="text-sm font-black text-foreground">Sign in to view deposit history</p>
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
      ) : deposits.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card p-8 text-center">
          <ArrowDownLeft className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-bold text-foreground">No Deposits Yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Your Telebirr & CBE receipts will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {deposits.map((dep) => {
            const statusUpper = (dep.status || "").toUpperCase();
            const statusClass =
              statusUpper === "APPROVED"
                ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                : statusUpper === "REJECTED"
                  ? "bg-rose-500/15 text-rose-500 border-rose-500/30"
                  : "bg-amber-500/15 text-amber-500 border-amber-500/30";

            return (
              <div
                key={dep.id}
                className="rounded-2xl border border-border bg-card p-3.5 shadow-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                      <ArrowDownLeft className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-foreground">
                        {dep.provider}
                      </p>
                      <p className="truncate text-[10px] text-muted-foreground tabular-nums">
                        Ref: {dep.transactionRef}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-black text-emerald-500 tabular-nums">
                      +{Number(dep.verifiedAmount || dep.amount).toLocaleString()} {CURRENCY}
                    </p>
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${statusClass}`}
                    >
                      {dep.status}
                    </span>
                  </div>
                </div>

                {dep.rejectionReason && (
                  <p className="rounded-lg bg-rose-500/10 px-2.5 py-1 text-[10px] font-medium text-rose-500">
                    Reason: {dep.rejectionReason}
                  </p>
                )}

                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {new Date(dep.createdAt).toLocaleString()}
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
