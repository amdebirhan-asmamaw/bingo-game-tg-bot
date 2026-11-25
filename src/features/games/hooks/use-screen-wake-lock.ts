"use client";

import { useEffect } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

/**
 * Keeps mobile screens awake during active live Bingo rounds using the
 * Web Screen Wake Lock API (`navigator.wakeLock`), safely degrading where unsupported.
 */
export function useScreenWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined" || typeof navigator === "undefined") {
      return;
    }

    const wakeLockApi = (
      navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
      }
    ).wakeLock;

    if (!wakeLockApi) return;

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== "visible") return;
      try {
        sentinel = await wakeLockApi.request("screen");
      } catch {
        // Wake lock denied or unsupported in this WebView
      }
    };

    void acquire();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void acquire();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [active]);
}
