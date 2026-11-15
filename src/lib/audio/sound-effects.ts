/**
 * Web Audio sound effects engine for Bingo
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
      window.removeEventListener("click", unlock);
      window.removeEventListener("touchstart", unlock);
    };

    window.addEventListener("click", unlock, { once: true });
    window.addEventListener("touchstart", unlock, { once: true });
  }

  public unlockAudio() {
    if (this.isUnlocked) return;
    try {
      const AudioContextClass =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.audioCtx = new AudioContextClass();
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

  public async playSound(soundName: "ball_called" | "bingo_valid" | "game_start" | "winner_window") {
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
        const response = await fetch(`/sounds/${soundName}.wav`);
        const arrayBuffer = await response.arrayBuffer();
        const decodedBuffer = await this.audioCtx.decodeAudioData(arrayBuffer);
        this.soundBuffers.set(soundName, decodedBuffer);
      }

      const buffer = this.soundBuffers.get(soundName);
      if (buffer && this.audioCtx) {
        const source = this.audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.audioCtx.destination);
        source.start(0);
      }
    } catch {
      // Audio playback failed or blocked by browser policy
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
