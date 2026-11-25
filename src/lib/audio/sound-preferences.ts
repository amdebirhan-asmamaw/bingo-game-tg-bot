export interface SoundPreferences {
  masterEnabled: boolean;
  ballCalled: boolean;
  gameStart: boolean;
  winnerWindow: boolean;
  validBingo: boolean;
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
  winnerWindow: true,
  validBingo: true,
  countdownTick: true,
  cardDab: true,
  bingoFanfare: true,
  buttonTap: false,
  hapticsEnabled: true,
  voiceAnnouncerEnabled: false,
};

/**
 * In-memory cache + same-tab pub/sub so Header SoundToggle and /settings/sound
 * always stay in sync without re-parsing localStorage on every ball/tap.
 */
let cached: SoundPreferences | null = null;
let storageListenerAttached = false;
type PrefsListener = (prefs: SoundPreferences) => void;
const listeners = new Set<PrefsListener>();

function notifyListeners(prefs: SoundPreferences) {
  for (const listener of listeners) {
    listener(prefs);
  }
}

function readSoundPreferences(): SoundPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const legacyMuted = localStorage.getItem(LEGACY_MUTE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<SoundPreferences>) : {};
    const legacyFanfare =
      typeof parsed.bingoFanfare === "boolean" ? parsed.bingoFanfare : undefined;
    return {
      ...DEFAULT_SOUND_PREFERENCES,
      ...(legacyMuted === "true" ? { masterEnabled: false } : {}),
      ...(legacyFanfare !== undefined
        ? { winnerWindow: legacyFanfare, validBingo: legacyFanfare }
        : {}),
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
        cached = readSoundPreferences();
        notifyListeners(cached);
      }
    });
  }
  if (!cached) cached = readSoundPreferences();
  return cached;
}

export function subscribeSoundPreferences(listener: PrefsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveSoundPreferences(
  patch: Partial<SoundPreferences>,
): SoundPreferences {
  const next: SoundPreferences = {
    ...getSoundPreferences(),
    ...patch,
  };
  // Keep legacy bingoFanfare flag aligned when either fanfare channel changes.
  if ("winnerWindow" in patch || "validBingo" in patch) {
    next.bingoFanfare = next.winnerWindow || next.validBingo;
  }

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(LEGACY_MUTE_KEY, String(!next.masterEnabled));
    } catch {
      // Ignore storage quota issues
    }
  }

  cached = next;
  notifyListeners(next);
  return next;
}
