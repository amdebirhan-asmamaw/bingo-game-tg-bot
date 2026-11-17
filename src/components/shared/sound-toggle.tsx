"use client";

import React, { useState } from "react";
import { soundEffects } from "@/lib/audio/sound-effects";

export function SoundToggle() {
  const [muted, setMuted] = useState(() => soundEffects.getMuted());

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
      className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised text-sm text-foreground border border-border hover:border-amber-500/50 active:scale-90 transition"
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
