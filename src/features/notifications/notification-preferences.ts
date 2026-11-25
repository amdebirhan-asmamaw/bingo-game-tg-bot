import type { GamePushMode, LocalNotificationPreferences } from "@/features/settings/settings.types";

const LOCAL_PREF_KEY = "fb_notification_preferences";

export const DEFAULT_LOCAL_NOTIFICATION_PREFS: LocalNotificationPreferences = {
  gamePushMode: "REGISTERED_ONLY",
  newRoundAlert: true,
  depositStatusAlert: true,
  withdrawalStatusAlert: true,
  supportReplyAlert: true,
};

export function getLocalNotificationPreferences(): LocalNotificationPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_LOCAL_NOTIFICATION_PREFS;
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_PREF_KEY);
    if (!raw) return DEFAULT_LOCAL_NOTIFICATION_PREFS;
    return {
      ...DEFAULT_LOCAL_NOTIFICATION_PREFS,
      ...(JSON.parse(raw) as Partial<LocalNotificationPreferences>),
    };
  } catch {
    return DEFAULT_LOCAL_NOTIFICATION_PREFS;
  }
}

export function saveLocalNotificationPreferences(
  patch: Partial<LocalNotificationPreferences>,
): LocalNotificationPreferences {
  const next = {
    ...getLocalNotificationPreferences(),
    ...patch,
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCAL_PREF_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function updateLocalGamePushMode(gamePushMode: GamePushMode): LocalNotificationPreferences {
  return saveLocalNotificationPreferences({ gamePushMode });
}
