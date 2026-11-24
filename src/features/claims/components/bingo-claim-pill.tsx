"use client";

import { memo } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { CardClaimPhase } from "../claims.types";

interface BingoClaimPillProps {
  phase: CardClaimPhase;
  /** The card's pattern is complete for the active rule. */
  isReady: boolean;
  /** Claims are allowed right now (game live, card claimable, nothing in flight). */
  canClaim: boolean;
  onClaim: () => void;
}

/**
 * Compact BINGO button sized for 2-column live cartela headers (mobile `BingoClaimButton`).
 */
export const BingoClaimPill = memo(function BingoClaimPill({
  phase,
  isReady,
  canClaim,
  onClaim,
}: BingoClaimPillProps) {
  const t = useTranslations("arena");
  if (phase === "valid" || phase === "invalid") return null;
  const busy = phase === "submitting" || phase === "checking";

  return (
    <button
      type="button"
      onClick={onClaim}
      disabled={!canClaim || busy}
      aria-busy={busy}
      className={cn(
        "flex h-6 min-w-[60px] items-center justify-center gap-1 rounded-full px-2.5 text-[10px] font-black uppercase tracking-wider transition",
        busy
          ? "bg-[#F5C542] text-[#2B0A57]"
          : canClaim && isReady
            ? "animate-pulse bg-gradient-to-b from-[#F5C542] to-[#C9A227] text-[#2B0A57] shadow-sm shadow-amber-500/40 ring-1 ring-amber-200 active:scale-95"
            : canClaim
              ? "bg-gradient-to-b from-[#F5C542]/90 to-[#C9A227]/90 text-[#2B0A57] active:scale-95"
              : "cursor-not-allowed bg-surface-muted/90 text-muted-foreground/75",
      )}
    >
      {busy ? (
        <>
          <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-[#2B0A57] border-t-transparent" />
          <span className="text-[9px]">{t("checkingShort")}</span>
        </>
      ) : (
        <span>{phase === "failed" ? t("retryBingo") : t("bingo")}</span>
      )}
    </button>
  );
});
