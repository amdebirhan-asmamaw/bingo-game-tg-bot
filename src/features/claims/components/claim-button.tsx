"use client";

import React, { useRef, useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import { fireConfetti } from "@/lib/effects/confetti";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { claimAttemptStorage, claimsApi } from "../claims.api";
import type { BingoClaimResponse } from "../claims.types";
import { getReadableApiError } from "@/lib/http/api-client";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";

interface ClaimButtonProps {
  sessionId: string;
  eligibleCartelaId?: string;
  cartelaNumber?: number;
  isEligible: boolean;
  /** Allow manual tapping on manual-rule games even when local evaluator is uncertain. */
  allowManualOverride?: boolean;
  disabled?: boolean;
  compact?: boolean;
  onClaimResolved?: (result: BingoClaimResponse) => void;
}

export function ClaimButton({
  sessionId,
  eligibleCartelaId,
  cartelaNumber,
  isEligible,
  allowManualOverride = false,
  disabled = false,
  compact = false,
  onClaimResolved,
}: ClaimButtonProps) {
  const t = useTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingAttemptId, setPendingAttemptId] = useState<string | null>(null);
  const lastClickRef = useRef<number>(0);

  const canPress = Boolean(eligibleCartelaId) && (isEligible || allowManualOverride) && !disabled;

  const handleResolution = (response: BingoClaimResponse) => {
    onClaimResolved?.(response);

    if (response.status === "VALID" || response.isWinner) {
      setPendingAttemptId(null);
      haptics.notification("success");
      void soundEffects.playSound("bingo_valid", {
        dedupeKey: `claim-valid:${sessionId}:${response.claimAttemptId}`,
      });
      fireConfetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
      });
      toast.success(response.message || t("claimSuccess"));
      return;
    }

    if (response.status === "PENDING" || response.status === "CHECKING") {
      setPendingAttemptId(response.claimAttemptId);
      toast.info(response.message || "Your Bingo claim is still being verified.");
      return;
    }

    setPendingAttemptId(null);
    haptics.notification("error");
    toast.error(response.reason || response.message || t("claimInvalid"));
  };

  const handleClaim = async () => {
    const now = Date.now();
    if (!eligibleCartelaId || isSubmitting || !canPress || now - lastClickRef.current < 1500) {
      return;
    }
    lastClickRef.current = now;

    setIsSubmitting(true);
    haptics.impact("heavy");

    const existing = claimAttemptStorage.get(sessionId, eligibleCartelaId);
    const claimAttemptId =
      existing?.claimAttemptId ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2, 14)}`);

    try {
      const response = await claimsApi.submitAndResolveClaim({
        sessionId,
        gameCartelaId: eligibleCartelaId,
        claimAttemptId,
        clientTapAt: new Date().toISOString(),
        claimSource: "MANUAL",
      });
      handleResolution(response);
    } catch (err: unknown) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to submit Bingo claim"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecheck = async () => {
    if (!pendingAttemptId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await claimsApi.getClaimStatus(sessionId, pendingAttemptId);
      handleResolution(response);
    } catch (err) {
      toast.error(getReadableApiError(err, "Could not recheck Bingo claim"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    const diag = JSON.stringify(
      {
        sessionId,
        gameCartelaId: eligibleCartelaId,
        cartelaNumber,
        claimAttemptId: pendingAttemptId,
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(diag);
      const copiedMsg = "Claim diagnostics copied";
      toast.success(copiedMsg);
    } catch {
      toast.info(diag);
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void handleClaim()}
        disabled={!canPress || isSubmitting}
        className={`relative w-full overflow-hidden rounded-2xl font-black tracking-wider shadow-xl transition-all duration-200 active:scale-95 ${
          compact ? "py-2.5 text-xs" : "py-3.5 text-base"
        } ${
          isEligible
            ? "animate-bounce bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 shadow-amber-500/50 ring-4 ring-amber-400/50 hover:brightness-110"
            : allowManualOverride && canPress
              ? "border border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300"
              : "cursor-not-allowed border border-border bg-surface-muted text-muted-foreground"
        }`}
      >
        <span className="flex items-center justify-center gap-2">
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              <span>VERIFYING BINGO...</span>
            </>
          ) : (
            <>
              <span>🏆</span>
              <span>
                {cartelaNumber ? `${t("claimBingo")} (#${cartelaNumber})` : t("claimBingo")}
              </span>
            </>
          )}
        </span>
      </button>

      {pendingAttemptId && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px]">
          <span className="font-bold text-amber-700 dark:text-amber-300">
            Claim still pending verification
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleRecheck()}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-1 text-[10px] font-black text-slate-950"
            >
              <RefreshCw className={`h-3 w-3 ${isSubmitting ? "animate-spin" : ""}`} />
              <span>Recheck</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyDiagnostics()}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[10px] font-bold text-foreground"
              title="Copy claim diagnostics"
            >
              <Copy className="h-3 w-3" />
              <span>Log</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
