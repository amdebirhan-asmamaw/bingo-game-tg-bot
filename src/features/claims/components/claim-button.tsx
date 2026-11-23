"use client";

import React, { useRef, useState } from "react";
import { fireConfetti } from "@/lib/effects/confetti";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { claimsApi } from "../claims.api";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";

interface ClaimButtonProps {
  sessionId: string;
  eligibleCartelaId?: string;
  isEligible: boolean;
  disabled?: boolean;
  onClaimResolved?: (status: string) => void;
}

export function ClaimButton({
  sessionId,
  eligibleCartelaId,
  isEligible,
  disabled = false,
  onClaimResolved,
}: ClaimButtonProps) {
  const t = useTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const lastClickRef = useRef<number>(0);

  const handleClaim = async () => {
    const now = Date.now();
    if (!eligibleCartelaId || isSubmitting || disabled || now - lastClickRef.current < 2000) return;
    lastClickRef.current = now;

    setIsSubmitting(true);
    haptics.impact("heavy");

    const claimAttemptId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2, 14)}`;

    try {
      let response = await claimsApi.claimBingo({
        sessionId,
        gameCartelaId: eligibleCartelaId,
        claimAttemptId,
        clientTapAt: new Date().toISOString(),
        claimSource: "MANUAL",
      });

      if (response.status === "PENDING" || response.status === "CHECKING") {
        await new Promise((resolve) => setTimeout(resolve, 900));
        response = await claimsApi
          .getClaimStatus(sessionId, claimAttemptId)
          .catch(() => response);
      }

      onClaimResolved?.(response.status);

      if (response.status === "VALID" || response.status === "CHECKING" || response.status === "PENDING") {
        haptics.notification("success");
        void soundEffects.playSound("bingo_valid");
        fireConfetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
        const successMsg = response.message || t("claimSuccess");
        toast.success(successMsg);
      } else {
        haptics.notification("error");
        const errMsg = response.message || t("claimInvalid");
        toast.error(errMsg);
      }
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })
          ?.response?.data?.message ||
        (err instanceof Error ? err.message : null) ||
        "Failed to submit Bingo claim";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleClaim()}
      disabled={!isEligible || isSubmitting || disabled}
      className={`relative w-full overflow-hidden rounded-2xl py-3.5 text-base font-black tracking-wider shadow-xl transition-all duration-200 active:scale-95 ${
        isEligible
          ? "animate-bounce bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 shadow-amber-500/50 ring-4 ring-amber-400/50 hover:brightness-110"
          : "cursor-not-allowed border border-border bg-surface-muted text-muted-foreground"
      }`}
    >
      <span className="flex items-center justify-center gap-2">
        {isSubmitting ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
            <span>VERIFYING BINGO...</span>
          </>
        ) : (
          <>
            <span>🏆</span>
            <span>{t("claimBingo")}</span>
          </>
        )}
      </span>
    </button>
  );
}
