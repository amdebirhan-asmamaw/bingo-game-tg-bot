"use client";

import React, { useEffect, useState } from "react";
import { Gift, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import { SOCKET_EVENTS, type RegistrationCashbackPayload } from "@/lib/socket/socket-events";
import { socketService } from "@/lib/socket/socket-service";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";

/**
 * Celebratory banner shown when `wallet:registration_cashback` arrives for a
 * qualifying cartela milestone, matching mobile's `RegistrationCashbackCelebration`.
 */
export function CashbackCelebrationBanner() {
  const t = useTranslations();
  const { data: session, status } = useSession();
  const isAuthenticated =
    status === "authenticated" &&
    Boolean(session?.authenticated) &&
    !session?.error;
  const [reward, setReward] = useState<RegistrationCashbackPayload | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    return socketService.on(SOCKET_EVENTS.WALLET_REGISTRATION_CASHBACK, (raw) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as RegistrationCashbackPayload | null;
      if (!payload || payload.amount == null) return;
      setReward(payload);
      haptics.notification("success");
      fireConfetti({ particleCount: 70, spread: 60, origin: { y: 0.2 } });
    });
  }, [isAuthenticated]);

  useEffect(() => {
    if (!reward) return;
    const id = setTimeout(() => setReward(null), 9_000);
    return () => clearTimeout(id);
  }, [reward]);

  if (!reward) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 top-16 z-50 mx-auto max-w-md rounded-2xl border-2 border-emerald-500 bg-card p-3.5 shadow-2xl animate-in fade-in-0 slide-in-from-top-3"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
          <Gift className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            {t("cashbackBanner")}
          </p>
          <p className="mt-0.5 text-sm font-black text-foreground tabular-nums">
            +{Number(reward.amount).toLocaleString()} {CURRENCY} credited!
          </p>
          {reward.sessionQualifyingCount != null && (
            <p className="text-[11px] text-muted-foreground">
              Milestone reached: {reward.sessionQualifyingCount} cartelas this round.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setReward(null)}
          aria-label={t("cancel")}
          className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
