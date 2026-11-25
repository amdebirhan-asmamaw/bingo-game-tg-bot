"use client";

import React from "react";
import { Gift, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";

interface WelcomeBonusBannerProps {
  bonusCartelas: number;
}

export function WelcomeBonusBanner({ bonusCartelas }: WelcomeBonusBannerProps) {
  const t = useTranslations("walletFlow");
  if (bonusCartelas <= 0) return null;

  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-purple-500/10 px-3.5 py-2.5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-300">
        <Gift className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1 text-xs font-black text-amber-700 dark:text-amber-300">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("welcomeBonusTitle")}</span>
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-foreground/80">
          {t("welcomeBonusSubtitle", { count: bonusCartelas })}
        </p>
      </div>
    </div>
  );
}
