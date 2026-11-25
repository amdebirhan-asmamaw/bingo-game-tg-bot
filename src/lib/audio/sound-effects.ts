import {
  getSoundPreferences,
  saveSoundPreferences,
  type SoundPreferences,
} from "./sound-preferences";

export type BingoSoundName =
  | "ball_called"
  | "bingo_valid"
  | "game_start"
  | "winner_window"
  | "countdown_tick"
  | "card_dab"
  | "button_tap";

export interface PlaySoundOptions {
  forcePreview?: boolean;
  dedupeKey?: string;
}

const DEDUPE_TTL_MS = 15_000;
const DEDUPE_MAX_ENTRIES = 64;

const LOCALE_TO_SPEECH_LANG: Record<string, string> = {
  en: "en-US",
  am: "am-ET",
  om: "om-ET",
  ti: "ti-ET",
};

/**
 * Web Audio sound effects engine for Bingo with gesture unlocking,
 * visibility guards, event deduplication, and synthetic tone fallbacks.
 */
class SoundEffectsManager {
  private audioCtx: AudioContext | null = null;
  private soundBuffers = new Map<string, AudioBuffer>();
  private recentDedupeKeys = new Map<string, number>();
  private prefs: SoundPreferences = getSoundPreferences();
  private isUnlocked = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.prefs = getSoundPreferences();
      this.attachUnlockListener();
    }
  }

  private attachUnlockListener() {
    const events = ["click", "touchstart", "pointerdown"] as const;
    const unlock = () => {
      this.unlockAudio();
      if (this.isUnlocked) {
        events.forEach((name) => window.removeEventListener(name, unlock));
      }
    };
    events.forEach((name) => window.addEventListener(name, unlock, { passive: true }));
  }

  public unlockAudio() {
    if (this.isUnlocked && this.audioCtx && this.audioCtx.state === "running") return;
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (AudioContextClass) {
        if (!this.audioCtx) {
          this.audioCtx = new AudioContextClass();
        }
        if (this.audioCtx.state === "suspended") {
          void this.audioCtx.resume();
        }
        this.isUnlocked = true;
      }
    } catch {
      // Audio context unlock blocked
    }
  }

  public getPreferences(): SoundPreferences {
    if (typeof window !== "undefined") {
      this.prefs = getSoundPreferences();
    }
    return this.prefs;
  }

  public updatePreferences(patch: Partial<SoundPreferences>): SoundPreferences {
    this.prefs = saveSoundPreferences(patch);
    return this.prefs;
  }

  public setMuted(muted: boolean) {
    this.prefs = saveSoundPreferences({ masterEnabled: !muted });
  }

  public getMuted(): boolean {
    return !this.getPreferences().masterEnabled;
  }

  private isSoundAllowed(soundName: BingoSoundName): boolean {
    const p = this.getPreferences();
    if (!p.masterEnabled) return false;
    switch (soundName) {
      case "ball_called":
        return p.ballCalled;
      case "game_start":
        return p.gameStart;
      case "countdown_tick":
        return p.countdownTick;
      case "card_dab":
        return p.cardDab;
      case "winner_window":
        return p.winnerWindow;
      case "bingo_valid":
        return p.validBingo;
      case "button_tap":
        return p.buttonTap;
      default:
        return true;
    }
  }

  private shouldSkipDedupe(dedupeKey: string | undefined): boolean {
    if (!dedupeKey) return false;
    const now = Date.now();
    const prev = this.recentDedupeKeys.get(dedupeKey);
    if (prev !== undefined && now - prev < DEDUPE_TTL_MS) {
      return true;
    }
    this.recentDedupeKeys.set(dedupeKey, now);
    if (this.recentDedupeKeys.size > DEDUPE_MAX_ENTRIES) {
      const oldest = this.recentDedupeKeys.keys().next().value;
      if (oldest !== undefined) this.recentDedupeKeys.delete(oldest);
    }
    return false;
  }

  private playSynthesizedTone(freq: number, duration: number, type: OscillatorType = "sine") {
    if (!this.audioCtx) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.11, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch {
      // Audio playback blocked
    }
  }

  public async playSound(
    soundName: BingoSoundName,
    optionsOrPreview: boolean | PlaySoundOptions = false,
  ) {
    if (typeof window === "undefined") return;
    const forcePreview =
      typeof optionsOrPreview === "boolean"
        ? optionsOrPreview
        : Boolean(optionsOrPreview.forcePreview);
    const dedupeKey =
      typeof optionsOrPreview === "object" ? optionsOrPreview.dedupeKey : undefined;

    if (
      !forcePreview &&
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }
    if (!forcePreview && !this.isSoundAllowed(soundName)) return;
    if (!forcePreview && this.shouldSkipDedupe(dedupeKey)) return;

    try {
      this.unlockAudio();

      if (!this.audioCtx) {
        if (
          soundName === "ball_called" ||
          soundName === "bingo_valid" ||
          soundName === "game_start" ||
          soundName === "winner_window"
        ) {
          const audio = new Audio(`/sounds/${soundName}.mp3`);
          audio.play().catch(() => {});
        }
        return;
      }

      if (soundName === "card_dab") {
        this.playSynthesizedTone(720, 0.08, "triangle");
        return;
      }
      if (soundName === "countdown_tick") {
        this.playSynthesizedTone(920, 0.06, "sine");
        return;
      }
      if (soundName === "button_tap") {
        this.playSynthesizedTone(480, 0.04, "sine");
        return;
      }

      if (!this.soundBuffers.has(soundName)) {
        try {
          const response = await fetch(`/sounds/${soundName}.mp3`);
          if (!response.ok) throw new Error("Sound fetch failed");
          const arrayBuffer = await response.arrayBuffer();
          const decodedBuffer = await this.audioCtx.decodeAudioData(arrayBuffer);
          this.soundBuffers.set(soundName, decodedBuffer);
        } catch {
          if (soundName === "ball_called") this.playSynthesizedTone(587.33, 0.2);
          else if (soundName === "game_start") this.playSynthesizedTone(440.0, 0.35);
          else if (soundName === "bingo_valid") this.playSynthesizedTone(880.0, 0.4);
          else if (soundName === "winner_window") this.playSynthesizedTone(1046.5, 0.5);
          else this.playSynthesizedTone(440.0, 0.25);
          return;
        }
      }

      const buffer = this.soundBuffers.get(soundName);
      if (buffer && this.audioCtx) {
        const source = this.audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioCtx.destination);
        source.start(0);
      }
    } catch {
      // Audio playback blocked by browser policy
    }
  }

  public announceBall(letter: string, number: number, dedupeKey?: string, locale?: string) {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    const effectiveKey = dedupeKey ?? `ball:${letter}:${number}`;
    if (this.shouldSkipDedupe(`announce:${effectiveKey}`)) return;

    void this.playSound("ball_called", { dedupeKey: `sound:${effectiveKey}` });
    const prefs = this.getPreferences();

    if (
      prefs.masterEnabled &&
      prefs.voiceAnnouncerEnabled &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(`${letter} ${number}`);
        const docLang =
          locale ||
          (typeof document !== "undefined" ? document.documentElement.lang : "en") ||
          "en";
        utterance.lang = LOCALE_TO_SPEECH_LANG[docLang.slice(0, 2).toLowerCase()] ?? "en-US";
        utterance.rate = 1.05;
        utterance.volume = 0.85;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors
      }
    }
  }
}

export const soundEffects = new SoundEffectsManager();
