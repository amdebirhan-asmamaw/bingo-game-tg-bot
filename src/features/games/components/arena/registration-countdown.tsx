"use client";

import { Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import { CURRENCY } from "@/lib/utils/money.util";
import { useSecondsUntil } from "../../hooks/use-server-now";

function formatMmSs(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** "Game starts in m:ss" + entry fee, on the server clock. */
export function RegistrationCountdown({
  scheduledStartAt,
  entryFee,
  isFree,
}: {
  scheduledStartAt: string | null;
  entryFee: number;
  isFree: boolean;
}) {
  const t = useTranslations("arena");
  const seconds = useSecondsUntil(scheduledStartAt);
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5">
      <div className="flex items-center gap-2">
        <Timer className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        <div>
          <p className="text-xs font-black text-emerald-800 dark:text-emerald-200">{t("registrationOpen")}</p>
          <p className="text-[11px] tabular-nums text-emerald-700/80 dark:text-emerald-300/80">
            {isFree ? t("freeEntry") : `${t("entryFee")}: ${entryFee.toLocaleString()} ${CURRENCY}`}
          </p>
        </div>
      </div>
      {scheduledStartAt && (
        <div className="text-right">
          <p className="text-[9px] font-bold uppercase text-emerald-700/80 dark:text-emerald-300/80">{t("startsIn")}</p>
          <p className="text-lg font-black tabular-nums text-emerald-800 dark:text-emerald-200" aria-live="off">
            {formatMmSs(seconds)}
          </p>
        </div>
      )}
    </div>
  );
}
