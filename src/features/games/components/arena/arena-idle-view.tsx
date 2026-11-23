"use client";

import { Sparkles, Ticket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import type { QueueSlot } from "../../games.types";
import { getLocalizedRuleName } from "../../patterns/game-rule-catalog";

/** No round to follow: explain, and list the upcoming queue (read-only, like mobile). */
export function ArenaIdleView({ queue }: { queue: readonly QueueSlot[] }) {
  const t = useTranslations("arena");
  const locale = useLocale();
  return (
    <div className="space-y-4 py-2">
      <div className="flex flex-col items-center gap-4 rounded-3xl border border-border bg-card p-7 text-center shadow-sm">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
          <Sparkles className="h-7 w-7" />
        </div>
        <div>
          <h3 className="text-lg font-black text-foreground">{t("idleTitle")}</h3>
          <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">{t("idleBody")}</p>
        </div>
        <Link
          href="/play/big-game"
          onClick={() => haptics.selection()}
          className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-black text-amber-700 dark:text-amber-300"
        >
          <Ticket className="h-4 w-4" />
          {t("openBigGame")}
        </Link>
      </div>

      {queue.length > 0 && (
        <section className="space-y-2.5 rounded-3xl border border-border bg-card p-4 shadow-sm">
          <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">{t("upcomingGames")}</h4>
          <ul className="space-y-2">
            {queue.map((slot) => (
              <li key={slot.slotId} className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-foreground">
                    {slot.ruleKey ? getLocalizedRuleName(slot.ruleKey, locale, slot.name ?? undefined) : slot.name ?? t("nextGame")}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {slot.category === "BONUS" ? t("freeEntry") : `${t("entryFee")}: ${slot.entryFee.toLocaleString()} ${CURRENCY}`}
                  </p>
                </div>
                <span className="rounded-lg border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                  {t(`category.${slot.category}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
