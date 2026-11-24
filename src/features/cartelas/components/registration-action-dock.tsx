"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import type { RegistrationCost } from "../registration-rules";

interface RegistrationActionDockProps {
  selectMode: boolean;
  selectedCount: number;
  cost: RegistrationCost;
  cashBalance: number;
  isBusy: boolean;
  onClear: () => void;
  onExitSelectMode: () => void;
  onReview: () => void;
}

/**
 * Sticky bottom dock displayed only while Multi-Select mode is active
 * (mirrors mobile `RegistrationActionDock`).
 */
export function RegistrationActionDock({
  selectMode,
  selectedCount,
  cost,
  cashBalance,
  isBusy,
  onClear,
  onExitSelectMode,
  onReview,
}: RegistrationActionDockProps) {
  const t = useTranslations("arena");
  if (!selectMode) return null;

  const insufficient = selectedCount > 0 && cost.cashCost > cashBalance;

  return (
    <div className="sticky bottom-16 z-20 flex items-center justify-between gap-2 rounded-2xl border border-live-cluster-border bg-card/95 px-3 py-2 shadow-lg backdrop-blur-md animate-in slide-in-from-bottom-2 duration-150">
      <div className="min-w-0">
        <p className="truncate text-xs font-black tabular-nums text-foreground">
          {t("selectedCount", { count: selectedCount })}
        </p>
        {selectedCount > 0 && (
          <p className="truncate text-[10px] font-bold tabular-nums text-muted-foreground">
            {cost.ticketsUsed > 0
              ? t("ticketsUsed", { count: cost.ticketsUsed })
              : cost.cashCost === 0 && cost.bonusUsed > 0
                ? t("bonusUsed", { count: cost.bonusUsed })
                : `${cost.cashCost.toLocaleString()} ${CURRENCY}`}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {selectedCount === 0 ? (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onExitSelectMode();
            }}
            className="h-9 rounded-xl border border-border bg-surface-raised px-3.5 text-xs font-bold text-foreground active:scale-95"
          >
            {t("exitSelect")}
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                haptics.selection();
                onClear();
              }}
              className="h-9 rounded-xl border border-border bg-surface-raised px-3 text-xs font-bold text-muted-foreground active:scale-95 disabled:opacity-45"
            >
              {t("clearShort")}
            </button>

            {insufficient ? (
              <Link
                href="/wallet/deposit"
                className="flex h-9 items-center rounded-xl bg-rose-600 px-3.5 text-xs font-black text-white active:scale-95"
              >
                {t("depositToPlay")}
              </Link>
            ) : (
              <button
                type="button"
                disabled={isBusy || cost.ticketShortfall > 0}
                onClick={() => {
                  haptics.selection();
                  onReview();
                }}
                className="h-9 rounded-xl bg-[#4C1D95] px-4 text-xs font-black text-white shadow-sm active:scale-95 disabled:opacity-45 dark:bg-[#F5C542] dark:text-[#0D0A14]"
              >
                {isBusy ? t("registering") : t("reviewCount", { count: selectedCount })}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
