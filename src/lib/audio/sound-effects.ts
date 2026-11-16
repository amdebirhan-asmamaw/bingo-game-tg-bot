/**
 * Web Audio sound effects engine for Bingo with gesture unlocking,
 * audio context resumption, and synthetic tone fallbacks for slow mobile data.
 */

class SoundEffectsManager {
  private audioCtx: AudioContext | null = null;
  private soundBuffers = new Map<string, AudioBuffer>();
  private isMuted: boolean = false;
  private isUnlocked: boolean = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.isMuted = localStorage.getItem("fb_sound_muted") === "true";
      this.attachUnlockListener();
    }
  }

  private attachUnlockListener() {
    const unlock = () => {
      this.unlockAudio();
    };

    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("pointerdown", unlock, { passive: true });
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
          this.audioCtx.resume();
        }
        this.isUnlocked = true;
      }
    } catch (e) {
      console.warn("Could not unlock AudioContext:", e);
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (typeof window !== "undefined") {
      localStorage.setItem("fb_sound_muted", String(muted));
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  private playSynthesizedTone(freq: number, duration: number) {
    if (!this.audioCtx) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(0.12, this.audioCtx.currentTime);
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
    soundName: "ball_called" | "bingo_valid" | "game_start" | "winner_window",
  ) {
    if (this.isMuted || typeof window === "undefined") return;

    try {
      this.unlockAudio();

      if (!this.audioCtx) {
        // Fallback to HTMLAudioElement
        const audio = new Audio(`/sounds/${soundName}.wav`);
        audio.play().catch(() => {});
        return;
      }

      if (!this.soundBuffers.has(soundName)) {
        try {
          const response = await fetch(`/sounds/${soundName}.wav`);
          if (!response.ok) throw new Error("Sound fetch failed");
          const arrayBuffer = await response.arrayBuffer();
          const decodedBuffer = await this.audioCtx.decodeAudioData(arrayBuffer);
          this.soundBuffers.set(soundName, decodedBuffer);
        } catch {
          // Instant synthesized tone fallback if file fetch is slow or unavailable
          if (soundName === "ball_called") this.playSynthesizedTone(587.33, 0.2); // D5
          else if (soundName === "bingo_valid") this.playSynthesizedTone(880.0, 0.4); // A5
          else if (soundName === "winner_window") this.playSynthesizedTone(1046.5, 0.5); // C6
          else this.playSynthesizedTone(440.0, 0.25); // A4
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

  public announceBall(letter: string, number: number) {
    this.playSound("ball_called");

    // Optional TTS announcement if speech synthesis is supported
    if (!this.isMuted && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(`${letter} ${number}`);
        utterance.rate = 1.1;
        utterance.volume = 0.8;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors
      }
    }
  }
}

export const soundEffects = new SoundEffectsManager();
