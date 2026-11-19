import { getTelegramWebApp } from "./telegram-sdk";
import { getSoundPreferences } from "@/lib/audio/sound-preferences";

function canVibrate(): boolean {
  if (typeof window === "undefined") return false;
  return getSoundPreferences().hapticsEnabled;
}

export const haptics = {
  impact(style: "light" | "medium" | "heavy" | "rigid" | "soft" = "medium") {
    if (!canVibrate()) return;
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.impactOccurred(style);
    } catch {
      // Ignore if not supported
    }
  },

  notification(type: "error" | "success" | "warning") {
    if (!canVibrate()) return;
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.notificationOccurred(type);
    } catch {
      // Ignore if not supported
    }
  },

  selection() {
    if (!canVibrate()) return;
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.selectionChanged();
    } catch {
      // Ignore if not supported
    }
  },
};
