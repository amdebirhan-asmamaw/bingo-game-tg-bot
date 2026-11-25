"use client";

import React from "react";
import { ArrowDownLeft, ArrowUpRight, Lock, Sparkles, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCashbackConfigQuery, useWalletQuery } from "../wallet.queries";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

export function BalanceCard() {
  const { data: wallet, isLoading } = useWalletQuery();
  const { data: cashback } = useCashbackConfigQuery();
  const t = useTranslations();

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{t("cashBalance")}</span>
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live Wallet
        </span>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-black tracking-tight text-foreground tabular-nums">
          {isLoading ? "..." : (wallet?.balance ?? 0).toLocaleString()}
        </span>
        <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
          {CURRENCY}
        </span>
      </div>

      {/* 3-Column Wallet Breakdown */}
      <div className="grid grid-cols-3 gap-2 border-t border-border/80 pt-3">
        <div className="rounded-xl bg-surface-raised p-2.5 border border-border/60">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Lock className="h-3 w-3" />
            <span className="truncate">{t("holdBalance")}</span>
          </div>
          <p className="mt-1 text-xs font-black text-foreground tabular-nums">
            {(wallet?.lockedBalance ?? 0).toLocaleString()} {CURRENCY}
          </p>
        </div>

        <div className="rounded-xl bg-surface-raised p-2.5 border border-border/60">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Sparkles className="h-3 w-3 text-amber-500" />
            <span className="truncate">{t("bonusCartelas")}</span>
          </div>
          <p className="mt-1 text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {wallet?.bonusCartelas ?? 0}
          </p>
        </div>

        <div className="rounded-xl bg-surface-raised p-2.5 border border-border/60">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Ticket className="h-3 w-3 text-purple-600 dark:text-purple-400" />
            <span className="truncate">{t("tickets")}</span>
          </div>
          <p className="mt-1 text-xs font-black text-foreground tabular-nums">
            {wallet?.bigGameTicketBalance ?? 0}
          </p>
        </div>
      </div>

      {/* Cashback Promotion Banner */}
      {cashback?.enabled && Array.isArray(cashback.tiers) && cashback.tiers.length > 0 && (
        <div className="space-y-1 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-bold text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>{t("cashbackBanner")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 pl-5 text-[10px]">
            {[...cashback.tiers]
              .sort((a, b) => a.minCartelasInSession - b.minCartelasInSession)
              .map((tier) => (
                <span
                  key={tier.minCartelasInSession}
                  className="rounded-lg bg-amber-500/15 px-2 py-0.5 font-extrabold"
                >
                  {tier.minCartelasInSession}+ → {tier.rewardEtb} {CURRENCY}
                </span>
              ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/wallet/deposit"
          onClick={() => haptics.selection()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 py-2.5 text-xs font-black text-white shadow-md transition hover:opacity-90 active:scale-95 dark:bg-amber-500 dark:text-slate-950"
        >
          <ArrowDownLeft className="h-4 w-4" />
          <span>{t("deposit")}</span>
        </Link>
        <Link
          href="/wallet/withdraw"
          onClick={() => haptics.selection()}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground transition hover:border-amber-500/40 active:scale-95"
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>{t("withdraw")}</span>
        </Link>
      </div>
    </div>
  );
}
