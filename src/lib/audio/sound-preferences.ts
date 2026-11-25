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

/**
 * In-memory cache: haptics and sounds read preferences on every tap / ball, so
 * avoid re-parsing localStorage each time. Refreshed on save and cross-tab edits.
 */
let cached: SoundPreferences | null = null;
let storageListenerAttached = false;
const subscribers = new Set<() => void>();

function notifySoundSubscribers(): void {
  subscribers.forEach((listener) => listener());
}

export function subscribeSoundPreferences(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

function readSoundPreferences(): SoundPreferences {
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

export function getSoundPreferences(): SoundPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_PREFERENCES;
  }
  if (!storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener("storage", (event) => {
      if (event.key === STORAGE_KEY || event.key === LEGACY_MUTE_KEY || event.key === null) {
        cached = null;
        notifySoundSubscribers();
      }
    });
  }
  if (!cached) cached = readSoundPreferences();
  return cached;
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

  cached = next;
  notifySoundSubscribers();
  return next;
}
