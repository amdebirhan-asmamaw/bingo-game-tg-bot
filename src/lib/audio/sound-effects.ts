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

/**
 * Web Audio sound effects engine for Bingo with gesture unlocking,
 * audio context resumption, per-event granular preferences, and synthetic tone fallbacks.
 */
class SoundEffectsManager {
  private audioCtx: AudioContext | null = null;
  private soundBuffers = new Map<string, AudioBuffer>();
  /** In-flight decodes, so concurrent plays never fetch the same file twice. */
  private soundLoads = new Map<string, Promise<AudioBuffer | null>>();
  private preloaded = false;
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
      // One user gesture is enough; stop listening once the context is running.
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
        this.preloadGameSounds();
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
      case "bingo_valid":
      case "winner_window":
        return p.bingoFanfare;
      case "button_tap":
        return p.buttonTap;
      default:
        return true;
    }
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
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch {
      // Audio playback blocked
    }
  }

  /** Fetch + decode a sound once; concurrent callers share the same load. */
  private loadBuffer(soundName: string): Promise<AudioBuffer | null> {
    const cached = this.soundBuffers.get(soundName);
    if (cached) return Promise.resolve(cached);
    const inFlight = this.soundLoads.get(soundName);
    if (inFlight) return inFlight;
    const ctx = this.audioCtx;
    if (!ctx) return Promise.resolve(null);
    const load = fetch(`/sounds/${soundName}.mp3`)
      .then((response) => {
        if (!response.ok) throw new Error("Sound fetch failed");
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        this.soundBuffers.set(soundName, buffer);
        return buffer;
      })
      .catch(() => null)
      .finally(() => this.soundLoads.delete(soundName));
    this.soundLoads.set(soundName, load);
    return load;
  }

  /** Decode the live-game sounds right after audio unlocks, so ball 1 isn't late. */
  private preloadGameSounds() {
    if (this.preloaded || !this.audioCtx) return;
    this.preloaded = true;
    (["ball_called", "winner_window", "bingo_valid", "game_start"] as const).forEach(
      (name) => void this.loadBuffer(name),
    );
  }

  public async playSound(soundName: BingoSoundName, forcePreview = false) {
    if (typeof window === "undefined") return;
    if (!forcePreview && !this.isSoundAllowed(soundName)) return;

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
        const loaded = await this.loadBuffer(soundName);
        if (!loaded) {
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
        source.onended = () => source.disconnect();
        source.start(0);
      }
    } catch {
      // Audio playback blocked by browser policy
    }
  }

  private playedOnce = new Set<string>();

  /** Play a sound at most once per `key` (e.g. `winner_window:<sessionId>`). */
  public playOnce(soundName: BingoSoundName, key: string) {
    const fullKey = `${soundName}:${key}`;
    if (this.playedOnce.has(fullKey)) return;
    this.playedOnce.add(fullKey);
    if (this.playedOnce.size > 200) this.playedOnce.clear();
    void this.playSound(soundName);
  }

  public speakPhrase(text: string, forcePreview = false) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const prefs = this.getPreferences();
    if (!forcePreview && (!prefs.masterEnabled || !prefs.voiceAnnouncerEnabled)) return;
    try {
      this.unlockAudio();
      window.speechSynthesis.cancel?.();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.volume = 0.85;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis errors
    }
  }

  public announceBall(letter: string, number: number) {
    void this.playSound("ball_called");
    // Speech synthesis can block for a few ms: keep it out of the socket handler / render path.
    setTimeout(() => this.speakPhrase(`${letter} ${number}`), 0);
  }
}

export const soundEffects = new SoundEffectsManager();
