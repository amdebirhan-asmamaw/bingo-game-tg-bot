"use client";

import React, { useState } from "react";
import confetti from "canvas-confetti";
import { claimsApi } from "../claims.api";
import { haptics } from "@/lib/telegram/haptics";
import { soundEffects } from "@/lib/audio/sound-effects";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

interface ClaimButtonProps {
  sessionId: string;
  eligibleCartelaId?: string;
  isEligible: boolean;
  disabled?: boolean;
}

export function ClaimButton({
  sessionId,
  eligibleCartelaId,
  isEligible,
  disabled = false,
}: ClaimButtonProps) {
  const t = useTranslations();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleClaim = async () => {
    if (!eligibleCartelaId || isSubmitting || disabled) return;

    setIsSubmitting(true);
    haptics.impact("heavy");

    const claimAttemptId = crypto.randomUUID();

    try {
      const response = await claimsApi.claimBingo({
        sessionId,
        gameCartelaId: eligibleCartelaId,
        claimAttemptId,
      });

      if (response.status === "VALID" || response.status === "CHECKING") {
        haptics.notification("success");
        soundEffects.playSound("bingo_valid");
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 },
        });
        const successMsg = t("claimSuccess");
        toast.success(successMsg);
      } else {
        haptics.notification("error");
        const errMsg = response.message || t("claimInvalid");
        toast.error(errMsg);
      }
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || "Failed to submit Bingo claim";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClaim}
      disabled={!isEligible || isSubmitting || disabled}
      className={`relative w-full overflow-hidden rounded-2xl py-3.5 text-base font-black tracking-wider shadow-xl transition-all duration-200 active:scale-95 ${
        isEligible
          ? "animate-bounce bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 shadow-amber-500/50 hover:brightness-110 ring-4 ring-amber-400/50"
          : "bg-surface-muted text-muted-foreground cursor-not-allowed border border-border"
      }`}
    >
      <span className="flex items-center justify-center gap-2">
        {isSubmitting ? (
          "VERIFYING..."
        ) : (
          <>
            <span>🎉</span>
            <span>{t("claimBingo")}</span>
            <span>🎉</span>
          </>
        )}
      </span>
    </button>
  );
}
