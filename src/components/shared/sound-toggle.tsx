"use client";

import React, { useState, useEffect } from "react";
import { soundEffects } from "@/lib/audio/sound-effects";

export function SoundToggle() {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(soundEffects.getMuted());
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
      className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800/80 text-sm text-slate-300 border border-slate-700/60 hover:bg-slate-700 active:scale-90 transition"
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
