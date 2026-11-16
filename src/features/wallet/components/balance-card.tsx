"use client";

import React from "react";
import { useWalletQuery } from "../wallet.queries";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function BalanceCard() {
  const { data: wallet, isLoading } = useWalletQuery();
  const t = useTranslations();

  return (
    <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900/90 to-blue-950/40 p-5 shadow-2xl backdrop-blur-xl">
      <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
        <span>{t("balance")}</span>
        <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live Wallet
        </span>
      </div>

      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-black tracking-tight text-white">
          {isLoading ? "..." : (wallet?.balance ?? 0).toLocaleString()}
        </span>
        <span className="text-sm font-bold text-amber-400">ETB</span>
      </div>

      <div className="mt-4 flex items-center gap-3 border-t border-slate-800/80 pt-3 text-xs text-slate-300">
        <div className="flex items-center gap-1.5">
          <span className="text-amber-400">🎁</span>
          <span>
            {t("bonusCartelas")}:{" "}
            <strong className="text-white">{wallet?.bonusCartelas ?? 0}</strong>
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link
          href="/wallet"
          className="flex items-center justify-center rounded-xl bg-blue-600 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95"
        >
          ➕ {t("deposit")}
        </Link>
        <Link
          href="/wallet?tab=withdraw"
          className="flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700 active:scale-95"
        >
          ⬇️ {t("withdraw")}
        </Link>
      </div>
    </div>
  );
}
