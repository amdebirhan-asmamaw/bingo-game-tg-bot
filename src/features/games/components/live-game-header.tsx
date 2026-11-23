"use client";

import { memo } from "react";
import { Trophy, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { CURRENCY } from "@/lib/utils/money.util";
import type { LivePresentationPhase } from "../live-presentation-phase";

interface LiveGameHeaderProps {
  gameCode: string;
  ruleName: string;
  prizeAmount: number;
  registeredCount: number;
  phase: LivePresentationPhase;
  roundIndex?: number;
  roundCount?: number;
}

const PHASE_TONE: Partial<Record<LivePresentationPhase, string>> = {
  registrationOpen: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  liveCalling: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  liveWaitingFirstBall: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  winnerWindow: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
  checking: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
};

/** Game identity bar: code, rule, prize pool, players, phase. */
export const LiveGameHeader = memo(function LiveGameHeader({
  gameCode,
  ruleName,
  prizeAmount,
  registeredCount,
  phase,
  roundIndex,
  roundCount,
}: LiveGameHeaderProps) {
  const t = useTranslations("arena");
  return (
    <div className="rounded-2xl border border-border bg-card p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {t("gameCode", { code: gameCode })}
            {roundCount && roundCount > 1 ? ` · ${t("roundOf", { index: roundIndex ?? 1, count: roundCount })}` : ""}
          </p>
          <p className="truncate text-sm font-black text-foreground">{ruleName}</p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide",
            PHASE_TONE[phase] ?? "bg-surface-raised text-muted-foreground",
          )}
        >
          {t(`phase.${phase}`)}
        </span>
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 rounded-xl bg-surface-raised px-3 py-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <div>
            <p className="text-[9px] font-bold uppercase text-muted-foreground">{t("prizePool")}</p>
            <p className="text-sm font-black tabular-nums text-foreground">
              {prizeAmount.toLocaleString()} {CURRENCY}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-surface-raised px-3 py-2">
          <Users className="h-4 w-4 text-purple-600 dark:text-purple-300" />
          <div>
            <p className="text-[9px] font-bold uppercase text-muted-foreground">{t("cartelasInPlay")}</p>
            <p className="text-sm font-black tabular-nums text-foreground">{registeredCount}</p>
          </div>
        </div>
      </div>
    </div>
  );
});
