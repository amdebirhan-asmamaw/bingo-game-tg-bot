"use client";

import React from "react";
import { ArrowDownLeft, ArrowUpRight, Lock, RefreshCw, Sparkles, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useCashbackConfigQuery, useWalletQuery } from "../wallet.queries";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import { WelcomeBonusBanner } from "./welcome-bonus-banner";

export function BalanceCard() {
  const { data: wallet, isLoading, isError, refetch } = useWalletQuery();
  const { data: cashback } = useCashbackConfigQuery();
  const t = useTranslations();
  const tw = useTranslations("walletFlow");

  if (isError && !wallet) {
    return (
      <div className="rounded-3xl border border-rose-500/30 bg-card p-5 text-center shadow-sm space-y-3">
        <p className="text-sm font-black text-foreground">{tw("walletLoadErrorTitle")}</p>
        <p className="text-xs text-muted-foreground">{tw("walletLoadErrorSubtitle")}</p>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            void refetch();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tw("retry")}</span>
        </button>
      </div>
    );
  }

  const available = wallet?.balance ?? 0;
  const locked = wallet?.lockedBalance ?? 0;
  const total = wallet?.totalBalance ?? available + locked;
  const showTotalHero = locked > 0;
  const heroAmount = showTotalHero ? total : available;
  const heroFormatted = formatMoney(heroAmount)?.replace(` ${CURRENCY}`, "") ?? "0.00";

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors space-y-4">
      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{showTotalHero ? tw("walletTotalBalance") : t("cashBalance")}</span>
        <span className="flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          {tw("liveWalletBadge")}
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-black tracking-tight text-foreground tabular-nums">
            {isLoading ? "..." : heroFormatted}
          </span>
          <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
            {CURRENCY}
          </span>
        </div>
        {showTotalHero && !isLoading ? (
          <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {tw("walletAvailableBalance")}: {formatMoney(available)}
          </p>
        ) : null}
      </div>

      {/* 3-Column Wallet Breakdown */}
      <div className="grid grid-cols-3 gap-2 border-t border-border/80 pt-3">
        <div className="rounded-xl bg-surface-raised p-2.5 border border-border/60">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{t("holdBalance")}</span>
          </div>
          <p className="mt-1 truncate text-xs font-black text-foreground tabular-nums">
            {formatMoney(locked) ?? `0.00 ${CURRENCY}`}
          </p>
        </div>

        <div className="rounded-xl bg-surface-raised p-2.5 border border-border/60">
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Sparkles className="h-3 w-3 shrink-0 text-amber-500" aria-hidden="true" />
            <span className="truncate">{t("bonusCartelas")}</span>
          </div>
          <p className="mt-1 text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums">
            {wallet?.bonusCartelas ?? 0}
          </p>
        </div>

        <Link
          href="/play/big-game"
          onClick={() => haptics.selection()}
          className="rounded-xl bg-surface-raised p-2.5 border border-border/60 transition hover:border-purple-500/40 active:scale-[0.98]"
        >
          <div className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground">
            <Ticket className="h-3 w-3 shrink-0 text-purple-600 dark:text-purple-400" aria-hidden="true" />
            <span className="truncate">{wallet?.bigGameName || t("tickets")}</span>
          </div>
          <p className="mt-1 text-xs font-black text-foreground tabular-nums">
            {wallet?.bigGameTicketBalance ?? 0}
          </p>
        </Link>
      </div>

      {/* Welcome Bonus Banner for first-time players */}
      {wallet?.isFirstTimePlayer && wallet.bonusCartelas > 0 ? (
        <WelcomeBonusBanner bonusCartelas={wallet.bonusCartelas} />
      ) : null}

      {/* Registration Cashback Tiers Banner */}
      {cashback?.enabled && cashback.tiers.length > 0 ? (
        <div className="space-y-1.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
            <span>{t("cashbackBanner")}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {cashback.tiers.map((tier) => (
              <span
                key={tier.minCartelasInSession}
                className="rounded-lg border border-amber-500/30 bg-background/60 px-2 py-0.5 text-[10px] font-black tabular-nums text-foreground"
              >
                {tw("cashbackTierChip", {
                  count: tier.minCartelasInSession,
                  reward: tier.rewardEtb,
                })}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/wallet/deposit"
          onClick={() => haptics.selection()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-purple-700 py-2.5 text-xs font-black text-white shadow-md transition hover:opacity-90 active:scale-95 dark:bg-amber-500 dark:text-slate-950"
        >
          <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
          <span>{t("deposit")}</span>
        </Link>
        <Link
          href="/wallet/withdraw"
          onClick={() => haptics.selection()}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground transition hover:border-amber-500/40 active:scale-95"
        >
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          <span>{t("withdraw")}</span>
        </Link>
      </div>
    </div>
  );
}
