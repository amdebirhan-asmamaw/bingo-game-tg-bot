"use client";

import { Eye, Timer, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { formatEtb } from "@/lib/utils/money.util";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";
import { useSecondsUntil } from "../hooks/use-server-now";

export interface WinnerBannerChip {
  cartelaId?: string;
  cartelaNumber: number;
  amount?: string | number | null;
}

interface WinnerWindowBannerProps {
  endsAt: string | null | undefined;
  isChainPause?: boolean;
  /** Chain pause or winner window: open the winning card(s). */
  onView?: () => void;
  /** Open the winning card dialog focused on one tapped cartela chip. */
  onWinnerTapped?: (cartelaNumber: number) => void;
  /** Winner chips shown on the banner (from socket payload or fetched results). */
  winners?: readonly WinnerBannerChip[] | null;
}

/** Winner window ("others can still claim on this ball") or chain inter-round pause. */
export function WinnerWindowBanner({
  endsAt,
  isChainPause = false,
  onView,
  onWinnerTapped,
  winners,
}: WinnerWindowBannerProps) {
  const t = useTranslations("arena");
  const secondsLeft = useSecondsUntil(endsAt);
  return (
    <div
      className={cn(
        "space-y-2 rounded-2xl border px-3.5 py-3",
        isChainPause ? "border-purple-500/40 bg-purple-500/10" : "border-amber-500/50 bg-amber-500/15",
      )}
    >
      <div className="flex items-center justify-between gap-3">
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
        <div className="flex shrink-0 items-center gap-1.5">
          {onView && (
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                onView();
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-[#F5C542] px-2.5 py-1.5 text-[11px] font-black text-[#2B0A57] active:scale-95"
            >
              <Eye className="h-3.5 w-3.5" />
              {t("view")}
            </button>
          )}
          {secondsLeft > 0 && (
            <span className="flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-black tabular-nums">
              <Timer className="h-3.5 w-3.5 text-amber-500" />
              {secondsLeft}s
            </span>
          )}
        </div>
      </div>
      {winners && winners.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {winners.map((w) => {
            const canTap = Boolean(onWinnerTapped || onView);
            const content = (
              <>
                <Trophy className="h-3 w-3 text-amber-500" />
                <span>#{w.cartelaNumber}</span>
                {w.amount != null && (
                  <span className="opacity-80">· {formatEtb(Number(w.amount))}</span>
                )}
              </>
            );
            if (!canTap) {
              return (
                <span
                  key={w.cartelaId ?? w.cartelaNumber}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-0.5 text-[10px] font-black tabular-nums text-foreground"
                >
                  {content}
                </span>
              );
            }
            return (
              <button
                key={w.cartelaId ?? w.cartelaNumber}
                type="button"
                onClick={() => {
                  haptics.selection();
                  if (onWinnerTapped) onWinnerTapped(w.cartelaNumber);
                  else onView?.();
                }}
                aria-label={`${t("viewWinningCard")} #${w.cartelaNumber}`}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/45 bg-card px-2 py-0.5 text-[10px] font-black tabular-nums text-foreground transition hover:border-amber-500 active:scale-95"
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
