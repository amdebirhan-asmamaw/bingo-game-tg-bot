"use client";

import { Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import { haptics } from "@/lib/telegram/haptics";

export function WalletGuestGate() {
  const t = useTranslations("walletFlow");
  const { openAuthModal } = useAuth();

  return (
    <div className="space-y-4 overflow-hidden rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-purple-700/10 text-purple-700 dark:bg-amber-500/10 dark:text-amber-400">
        <Wallet className="h-8 w-8" aria-hidden="true" />
      </div>
      <div>
        <h2 className="text-xl font-black text-foreground">{t("walletGuestTitle")}</h2>
        <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
          {t("walletGuestMessage")}
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          openAuthModal("guest_prompt");
        }}
        className="w-full rounded-2xl bg-purple-700 py-3.5 text-sm font-black text-white shadow-lg transition hover:bg-purple-600 active:scale-95 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
      >
        {t("walletGuestSignIn")}
      </button>
    </div>
  );
}
