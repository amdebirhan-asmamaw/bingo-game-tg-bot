"use client";

import React, { useSyncExternalStore } from "react";
import { soundEffects } from "@/lib/audio/sound-effects";
import {
  getSoundPreferences,
  subscribeSoundPreferences,
} from "@/lib/audio/sound-preferences";

const getMutedClient = () => !getSoundPreferences().masterEnabled;
const getMutedServer = () => false;

export function SoundToggle() {
  const muted = useSyncExternalStore(
    subscribeSoundPreferences,
    getMutedClient,
    getMutedServer,
  );

  const toggle = () => {
    soundEffects.setMuted(!muted);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={muted ? "Unmute Sound" : "Mute Sound"}
      className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised text-sm text-foreground border border-border hover:border-amber-500/50 active:scale-90 transition"
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
