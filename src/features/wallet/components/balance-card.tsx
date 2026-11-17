"use client";

import React from "react";
import { useWalletQuery } from "../wallet.queries";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function BalanceCard() {
  const { data: wallet, isLoading } = useWalletQuery();
  const t = useTranslations();

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors">
      <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
        <span>{t("balance")}</span>
        <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live Wallet
        </span>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-black tracking-tight text-foreground">
          {isLoading ? "..." : (wallet?.balance ?? 0).toLocaleString()}
        </span>
        <span className="text-sm font-bold text-amber-600 dark:text-amber-400">ETB</span>
      </div>

      <div className="mt-4 flex items-center gap-3 border-t border-border/80 pt-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="text-amber-500">🎁</span>
          <span>
            {t("bonusCartelas")}:{" "}
            <strong className="text-foreground">{wallet?.bonusCartelas ?? 0}</strong>
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link
          href="/wallet"
          className="flex items-center justify-center rounded-xl bg-purple-700 dark:bg-amber-500 py-2.5 text-xs font-bold text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
        >
          ➕ {t("deposit")}
        </Link>
        <Link
          href="/wallet?tab=withdraw"
          className="flex items-center justify-center rounded-xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground transition hover:border-amber-500/40 active:scale-95"
        >
          ⬇️ {t("withdraw")}
        </Link>
      </div>
    </div>
  );
}
