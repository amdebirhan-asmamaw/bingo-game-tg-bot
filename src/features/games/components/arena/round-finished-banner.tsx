"use client";

import { useEffect } from "react";
import { Award, LayoutGrid, Trophy } from "lucide-react";
import { useTranslations } from "next-intl";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";
import type { SessionWinnerResult } from "../../games.types";

interface RoundFinishedBannerProps {
  results: readonly SessionWinnerResult[];
  noWinner?: boolean;
  onOpenBoards?: () => void;
}

/**
 * Calm inline post-game summary matching mobile `RoundFinishedBanner`
 * (replaces forced auto-popping center WinnerDialog modal).
 */
export function RoundFinishedBanner({
  results,
  noWinner = false,
  onOpenBoards,
}: RoundFinishedBannerProps) {
  const t = useTranslations("arena");
  const iWon = results.some((r) => r.isMine);
  const myTotal = results.filter((r) => r.isMine).reduce((sum, r) => sum + r.amount, 0);

  useEffect(() => {
    if (!iWon) return;
    haptics.notification("success");
    fireConfetti({ particleCount: 110, spread: 75, origin: { y: 0.45 } });
  }, [iWon]);

  return (
    <div
      className={cn(
        "rounded-2xl border p-3 shadow-sm space-y-2 animate-in fade-in-0 duration-200",
        iWon
          ? "border-[#F5C542] bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#2B0A57] text-white"
          : "border-live-cluster-border bg-live-cluster text-foreground",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
              iWon ? "bg-[#F5C542] text-[#2B0A57]" : "bg-amber-500/15 text-amber-600 dark:text-[#F5C542]",
            )}
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className={cn("truncate text-xs font-black", iWon && "text-[#F5C542]")}>
              {noWinner
                ? t("noWinnerTitle")
                : iWon
                  ? `${t("youWon")} +${myTotal.toLocaleString()} ${CURRENCY}`
                  : t("roundFinishedTitle")}
            </p>
            <p className={cn("truncate text-[10px]", iWon ? "text-white/80" : "text-muted-foreground")}>
              {t("nextGameSoon")}
            </p>
          </div>
        </div>

        {results.length > 0 && onOpenBoards && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              onOpenBoards();
            }}
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-xl px-2.5 py-1.5 text-[10px] font-black transition active:scale-95",
              iWon
                ? "bg-[#F5C542] text-[#2B0A57]"
                : "border border-border bg-card text-foreground",
            )}
          >
            <LayoutGrid className="h-3 w-3" />
            <span>{t("viewBoards")}</span>
          </button>
        )}
      </div>

      {results.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {results.slice(0, 6).map((w) => (
            <span
              key={w.gameCartelaId}
              className={cn(
                "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black tabular-nums",
                w.isMine
                  ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-100 dark:text-emerald-200"
                  : iWon
                    ? "border-white/20 bg-white/10 text-white"
                    : "border-border bg-card text-foreground",
              )}
            >
              <Award className="h-3 w-3 text-amber-400" />
              <span>#{w.cartelaNumber}</span>
              <span className="opacity-80">· {w.amount.toLocaleString()} {CURRENCY}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
