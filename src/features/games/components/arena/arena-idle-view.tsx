"use client";

import { Sparkles, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";
import type { OperationsSnapshot } from "../../games.types";

export function ArenaIdleView({
  nextSlots,
  showBigGamePromo = true,
}: {
  nextSlots?: OperationsSnapshot["nextSlots"];
  showBigGamePromo?: boolean;
}) {
  const t = useTranslations();
  return (
    <div className="space-y-4 py-2">
      <div className="flex flex-col items-center justify-center space-y-4 rounded-3xl border border-border bg-card p-7 text-center shadow-sm">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-surface-raised text-amber-500">
          <Sparkles className="h-7 w-7" />
        </div>
        <div>
          <h3 className="text-lg font-black text-foreground">No Active Round</h3>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            Waiting for the next round to open. Scheduled slots appear below.
          </p>
        </div>
        {showBigGamePromo && (
          <Link
            href="/play/big-game"
            onClick={() => haptics.selection()}
            className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-black text-amber-600 dark:text-amber-300"
          >
            <Ticket className="h-4 w-4" />
            <span>Open Big Game Hub →</span>
          </Link>
        )}
      </div>

      {nextSlots && nextSlots.length > 0 && (
        <div className="space-y-2.5 rounded-3xl border border-border bg-card p-4 shadow-sm">
          <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
            {t("upcomingGames")}
          </h4>
          <div className="space-y-2">
            {nextSlots.map((slot) => (
              <div
                key={slot.id}
                className="flex items-center justify-between rounded-2xl border border-border bg-surface-raised p-3"
              >
                <div>
                  <p className="text-xs font-extrabold text-foreground">
                    {slot.name || `Round #${slot.slotNumber ?? "Next"}`}
                  </p>
                  <p className="text-[10px] tabular-nums text-muted-foreground">
                    Entry: {formatMoney(slot.entryFee)} {CURRENCY}
                    {slot.fixedPrizeAmount
                      ? ` · Prize: ${formatMoney(slot.fixedPrizeAmount)} ${CURRENCY}`
                      : ""}
                  </p>
                </div>
                <span className="rounded-lg border border-border bg-card px-2.5 py-1 text-[10px] font-bold uppercase text-muted-foreground">
                  {(slot.category || "NORMAL").replace(/_/g, " ")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
