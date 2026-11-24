"use client";

import React from "react";
import { Award, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { BigGamePremiumCard } from "./big-game-premium-card";

export function BigGameEmptyView() {
  const t = useTranslations("bigGameFlow");

  return (
    <div className="py-2">
      <BigGamePremiumCard className="text-center py-8 px-6 space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-[#F5C542] shadow-sm">
          <Award className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <h2 className="text-base font-black text-foreground">
            {t("noScheduledTitle")}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">
            {t("noScheduledBody")}
          </p>
        </div>

        <div>
          <Link
            href="/play"
            onClick={() => haptics.selection()}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-amber-500 hover:bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 shadow-md active:scale-95 transition"
          >
            <span>{t("backToArena")}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </BigGamePremiumCard>
    </div>
  );
}
