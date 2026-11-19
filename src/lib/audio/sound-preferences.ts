export interface SoundPreferences {
  masterEnabled: boolean;
  ballCalled: boolean;
  gameStart: boolean;
  countdownTick: boolean;
  cardDab: boolean;
  bingoFanfare: boolean;
  buttonTap: boolean;
  hapticsEnabled: boolean;
  voiceAnnouncerEnabled: boolean;
}

const STORAGE_KEY = "fb_sound_preferences";
const LEGACY_MUTE_KEY = "fb_sound_muted";

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  masterEnabled: true,
  ballCalled: true,
  gameStart: true,
  countdownTick: true,
  cardDab: true,
  bingoFanfare: true,
  buttonTap: false,
  hapticsEnabled: true,
  voiceAnnouncerEnabled: false,
};

export function getSoundPreferences(): SoundPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_PREFERENCES;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const legacyMuted = localStorage.getItem(LEGACY_MUTE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<SoundPreferences>) : {};
    return {
      ...DEFAULT_SOUND_PREFERENCES,
      ...(legacyMuted === "true" ? { masterEnabled: false } : {}),
      ...parsed,
    };
  } catch {
    return DEFAULT_SOUND_PREFERENCES;
  }
}

export function saveSoundPreferences(
  patch: Partial<SoundPreferences>,
): SoundPreferences {
  const next = {
    ...getSoundPreferences(),
    ...patch,
  };

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(LEGACY_MUTE_KEY, String(!next.masterEnabled));
    } catch {
      // Ignore storage quota issues
    }
  }

  return next;
}
