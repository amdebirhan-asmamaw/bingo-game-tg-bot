"use client";

import React, { useEffect, useState } from "react";
import { Coins, Sparkles, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RegistrationCashbackPayload } from "@/lib/socket/socket-events";
import { formatMoney } from "@/lib/utils/money.util";
import { haptics } from "@/lib/telegram/haptics";
import { subscribeRegistrationCashback } from "../wallet.queries";

const AUTO_DISMISS_MS = 9_000;

export function RegistrationCashbackCelebrationOverlay() {
  const t = useTranslations("walletFlow");
  const [event, setEvent] = useState<RegistrationCashbackPayload | null>(null);

  useEffect(() => {
    return subscribeRegistrationCashback((payload) => {
      haptics.notification("success");
      setEvent(payload);
    });
  }, []);

  useEffect(() => {
    if (!event) return;
    const timer = setTimeout(() => setEvent(null), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [event]);

  if (!event) return null;

  const rawReward = event.rewardEtb ?? event.amount ?? "";
  const formattedReward = formatMoney(rawReward) ?? `${rawReward} ETB`;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-live="polite"
      className="fixed inset-x-0 top-4 z-50 mx-auto flex max-w-sm justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto relative w-full overflow-hidden rounded-3xl border border-amber-500/40 bg-card/95 p-4 shadow-2xl backdrop-blur-md">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-md">
            <Coins className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 text-xs font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("cashbackRewardTitle")}</span>
            </p>
            <p className="mt-0.5 text-lg font-black tabular-nums text-foreground">
              +{formattedReward}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              {event.tierMinCartelas
                ? t("cashbackRewardBodyTier", {
                    count: event.tierMinCartelas,
                    amount: formattedReward,
                  })
                : t("cashbackRewardBody", { amount: formattedReward })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEvent(null)}
            aria-label={t("dismiss")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-surface-raised"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
