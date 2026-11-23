"use client";

import { Timer, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useSecondsUntil } from "../hooks/use-server-now";

interface WinnerWindowBannerProps {
  endsAt: string | null | undefined;
  isChainPause?: boolean;
}

/** Winner window ("others can still claim on this ball") or chain inter-round pause. */
export function WinnerWindowBanner({ endsAt, isChainPause = false }: WinnerWindowBannerProps) {
  const t = useTranslations("arena");
  const secondsLeft = useSecondsUntil(endsAt);
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3",
        isChainPause ? "border-purple-500/40 bg-purple-500/10" : "border-amber-500/50 bg-amber-500/15",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
        <div className="min-w-0">
          <p className="text-xs font-black text-foreground">
            {isChainPause ? t("chainPauseTitle") : secondsLeft > 0 ? t("winnerWindowTitle") : t("finalizingWinners")}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {isChainPause ? t("chainPauseBody") : t("winnerWindowBody")}
          </p>
        </div>
      </div>
      {secondsLeft > 0 && (
        <span className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-black tabular-nums">
          <Timer className="h-3.5 w-3.5 text-amber-500" />
          {secondsLeft}s
        </span>
      )}
    </div>
  );
}
