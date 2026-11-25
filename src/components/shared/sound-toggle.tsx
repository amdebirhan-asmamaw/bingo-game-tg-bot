"use client";

import React, { useEffect, useState } from "react";
import { soundEffects } from "@/lib/audio/sound-effects";
import {
  DEFAULT_SOUND_PREFERENCES,
  getSoundPreferences,
  subscribeSoundPreferences,
} from "@/lib/audio/sound-preferences";

export function SoundToggle() {
  // Initialize with SSR-safe default and hydrate after mount to avoid hydration mismatches.
  const [muted, setMuted] = useState(!DEFAULT_SOUND_PREFERENCES.masterEnabled);

  useEffect(() => {
    setMuted(!getSoundPreferences().masterEnabled);
    return subscribeSoundPreferences((prefs) => {
      setMuted(!prefs.masterEnabled);
    });
  }, []);

  const toggle = () => {
    const next = !muted;
    setMuted(next);
    soundEffects.setMuted(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={muted ? "Unmute Sound" : "Mute Sound"}
      aria-label={muted ? "Unmute Sound" : "Mute Sound"}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised text-sm text-foreground border border-border hover:border-amber-500/50 active:scale-90 transition"
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
