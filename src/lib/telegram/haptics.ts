import { getTelegramWebApp } from "./telegram-sdk";

export const haptics = {
  impact(style: "light" | "medium" | "heavy" | "rigid" | "soft" = "medium") {
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.impactOccurred(style);
    } catch {
      // Ignore if not supported
    }
  },

  notification(type: "error" | "success" | "warning") {
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.notificationOccurred(type);
    } catch {
      // Ignore if not supported
    }
  },

  selection() {
    try {
      const webApp = getTelegramWebApp();
      webApp?.HapticFeedback?.selectionChanged();
    } catch {
      // Ignore if not supported
    }
  },
};
