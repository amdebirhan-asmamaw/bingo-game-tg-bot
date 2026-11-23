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
 * The BINGO button in each card header (mobile `BingoClaimButton`).
 * Tapping is allowed whenever the game accepts claims, even if the local hint
 * disagrees — the server is the judge — but it only glows when the card is ready.
 */
export const BingoClaimPill = memo(function BingoClaimPill({ phase, isReady, canClaim, onClaim }: BingoClaimPillProps) {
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
        "flex h-7 min-w-[84px] items-center justify-center gap-1.5 rounded-full px-3 text-[12px] font-black tracking-wider transition",
        busy
          ? "bg-amber-400 text-purple-950"
          : canClaim && isReady
            ? "animate-pulse bg-amber-400 text-purple-950 shadow-md shadow-amber-500/40 ring-2 ring-amber-300 active:scale-95"
            : canClaim
              ? "bg-amber-400/80 text-purple-950 active:scale-95"
              : "cursor-not-allowed bg-surface-muted text-muted-foreground",
      )}
    >
      {busy ? (
        <>
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-purple-950 border-t-transparent" />
          <span>{t("checkingShort")}</span>
        </>
      ) : (
        <span>{phase === "failed" ? t("retryBingo") : t("bingo")}</span>
      )}
    </button>
  );
});
