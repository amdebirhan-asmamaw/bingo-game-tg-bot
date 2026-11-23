"use client";

import { Dices, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import type { RegistrationCost } from "../registration-rules";

interface BulkRegistrationBarProps {
  selectedCount: number;
  /** Cards the player may still register (Infinity when uncapped). */
  remaining: number;
  cost: RegistrationCost;
  cashBalance: number;
  isRegistering: boolean;
  disabled?: boolean;
  onQuickPick: (count: number) => void;
  onClear: () => void;
  onRegister: () => void;
}

const QUICK_PICKS = [1, 3, 5] as const;

export function BulkRegistrationBar({
  selectedCount,
  remaining,
  cost,
  cashBalance,
  isRegistering,
  disabled = false,
  onQuickPick,
  onClear,
  onRegister,
}: BulkRegistrationBarProps) {
  const t = useTranslations("arena");
  const insufficient = cost.cashCost > cashBalance;
  const atLimit = remaining <= 0;
  const capped = Number.isFinite(remaining);

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-auto flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          <Dices className="h-3.5 w-3.5" />
          {t("quickPick")}
        </span>
        {QUICK_PICKS.map((count) => (
          <button
            key={count}
            type="button"
            disabled={disabled || atLimit}
            onClick={() => {
              haptics.selection();
              onQuickPick(count);
            }}
            className="h-8 rounded-lg border border-border bg-surface-raised px-3 text-xs font-bold text-foreground active:scale-95 disabled:opacity-40"
          >
            +{count}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            onClear();
          }}
          disabled={selectedCount === 0}
          aria-label={t("clearSelection")}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-raised text-muted-foreground active:scale-95 disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
        <div className="min-w-0 text-[11px] text-muted-foreground">
          <p className="text-xs font-bold text-foreground">
            {t("selectedCount", { count: selectedCount })}
            {capped && <span className="ml-1 font-normal text-muted-foreground">{t("remainingCount", { count: remaining })}</span>}
          </p>
          <p className="tabular-nums">
            {t("total")}: <strong className="text-foreground">{cost.cashCost.toLocaleString()} {CURRENCY}</strong>
            {cost.bonusUsed > 0 && <> · {t("bonusUsed", { count: cost.bonusUsed })}</>}
            {cost.ticketsUsed > 0 && <> · {t("ticketsUsed", { count: cost.ticketsUsed })}</>}
          </p>
        </div>

        {insufficient ? (
          <Link
            href="/wallet/deposit"
            className="shrink-0 rounded-xl bg-rose-600 px-3.5 py-2.5 text-xs font-black text-white active:scale-95"
          >
            {t("depositToPlay")}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onRegister}
            disabled={disabled || selectedCount === 0 || isRegistering || cost.ticketShortfall > 0}
            className="shrink-0 rounded-xl bg-purple-800 px-4 py-2.5 text-xs font-black text-white shadow-md active:scale-95 disabled:opacity-40 dark:bg-amber-500 dark:text-slate-950"
          >
            {isRegistering ? t("registering") : t("registerCount", { count: selectedCount })}
          </button>
        )}
      </div>
    </div>
  );
}
