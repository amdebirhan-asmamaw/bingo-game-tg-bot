"use client";

import { useCallback, useEffect } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/use-auth";
import { useFeatureSettingsQuery } from "@/features/settings";
import { useClaimResolutions } from "@/features/claims/use-bingo-claims";
import { isQuietAutoBingoFailure } from "@/features/claims/claim-eligibility";
import type { ClaimResolution } from "@/features/claims/claim-store";
import { soundEffects } from "@/lib/audio/sound-effects";
import { fireConfetti } from "@/lib/effects/confetti";
import { haptics } from "@/lib/telegram/haptics";
import { disableClosingConfirmation, enableClosingConfirmation } from "@/lib/telegram/telegram-sdk";
import type { GameStatus } from "../games.types";

/** Auto-mark / auto-bingo are active only when the admin granted them AND the player enabled them. */
export function useArenaFeatureFlags(): { autoMark: boolean; autoBingo: boolean } {
  const { user } = useAuth();
  const { data: settings } = useFeatureSettingsQuery();
  return {
    autoMark: Boolean(
      (settings?.autoMarkGranted ?? user?.autoMarkGranted) && (settings?.autoMarkEnabled ?? user?.autoMarkEnabled),
    ),
    autoBingo: Boolean(
      (settings?.autoBingoGranted ?? user?.autoBingoGranted) && (settings?.autoBingoEnabled ?? user?.autoBingoEnabled),
    ),
  };
}

/** Key shared with the socket handler so each winner window (one per chain round) sounds once. */
export function winnerWindowSoundKey(sessionId: string, winnerWindowEndsAt: string | null | undefined): string {
  return `${sessionId}:${winnerWindowEndsAt ?? ""}`;
}

/** Lifecycle sounds (start once per session, each winner window once); closing confirmation + wake lock while live. */
export function useArenaLifecycleEffects(
  sessionId: string | undefined,
  status: GameStatus | undefined,
  winnerWindowEndsAt?: string | null,
): void {
  useEffect(() => {
    if (!sessionId || !status) return;
    if (status === "PLAYING") soundEffects.playOnce("game_start", sessionId);
    if (status === "WINNER_WINDOW") {
      soundEffects.playOnce("winner_window", winnerWindowSoundKey(sessionId, winnerWindowEndsAt));
    }
  }, [sessionId, status, winnerWindowEndsAt]);

  const isLive = status === "PLAYING" || status === "CHECKING" || status === "WINNER_WINDOW";
  useEffect(() => {
    if (!isLive) return;
    enableClosingConfirmation();

    let wakeLock: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const acquireWakeLock = async () => {
      if (disposed || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
      try {
        const wl = await (
          navigator as Navigator & {
            wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock?.request("screen");
        if (disposed && wl) {
          void wl.release().catch(() => {});
          return;
        }
        wakeLock = wl ?? null;
      } catch {
        // Ignore unsupported WebView wake lock errors
      }
    };

    void acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      disableClosingConfirmation();
      if (wakeLock) {
        void wakeLock.release().catch(() => {});
      }
    };
  }, [isLive]);
}

/** Toast / sound / haptics when one of my claims settles. Only VALID is celebrated. */
export function useClaimFeedback(sessionId: string | undefined): void {
  const t = useTranslations("arena");
  const onResolved = useCallback(
    (r: ClaimResolution) => {
      if (r.phase === "valid") {
        haptics.notification("success");
        soundEffects.playOnce("bingo_valid", `${sessionId}:${r.gameCartelaId}`);
        fireConfetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
        toast.success(t("claimValid"));
      } else if (r.phase === "invalid") {
        haptics.notification("error");
        const key = r.reasonCode === "INVALID_LATE_CLAIM" || r.reasonCode === "INVALID_PATTERN" ? r.reasonCode : "UNKNOWN";
        toast.error(t(`blockReason.${key}`));
      } else if (r.phase === "failed") {
        if (isQuietAutoBingoFailure(r.reasonCode)) return;
        haptics.notification("warning");
        // Chain round not open yet (pause / no new ball): not a false claim, just early.
        toast.error(t(r.reasonCode === "CHAIN_ROUND_NOT_STARTED" ? "claimWaitRoundBall" : "claimFailedRetry"));
      }
    },
    [sessionId, t],
  );
  useClaimResolutions(sessionId, onResolved);
}
