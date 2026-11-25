"use client";

import React, { useSyncExternalStore } from "react";
import { Play, Volume2, VolumeX, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { SubpageHeader } from "@/components/shared/telegram-back-button";
import {
  DEFAULT_SOUND_PREFERENCES,
  getSoundPreferences,
  subscribeSoundPreferences,
  type SoundPreferences,
} from "@/lib/audio/sound-preferences";
import { soundEffects, type BingoSoundName } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";

interface SoundToggleItem {
  key: keyof Omit<SoundPreferences, "masterEnabled" | "hapticsEnabled">;
  title: string;
  description: string;
  previewSound?: BingoSoundName;
  previewVoiceText?: string;
}

const SOUND_EVENT_ITEMS: SoundToggleItem[] = [
  {
    key: "ballCalled",
    title: "Called Ball Chime",
    description: "Chime each time a new B-I-N-G-O ball drops in a live round",
    previewSound: "ball_called",
  },
  {
    key: "gameStart",
    title: "Game & Round Start",
    description: "Introductory chime when registration ends and live game begins",
    previewSound: "game_start",
  },
  {
    key: "voiceAnnouncerEnabled",
    title: "Voice Number Caller",
    description: "Speak the letter & number aloud via device speech synthesis",
    previewVoiceText: "B 12",
  },
  {
    key: "cardDab",
    title: "Cartela Cell Dab",
    description: "Tactile pop sound when tapping numbers on your 5x5 card",
    previewSound: "card_dab",
  },
  {
    key: "countdownTick",
    title: "Round & Reserve Countdown",
    description: "Subtle tick during pre-game countdown and reservation timers",
    previewSound: "countdown_tick",
  },
  {
    key: "bingoFanfare",
    title: "Bingo & Winner Fanfare",
    description: "Victory fanfare when claiming Bingo or winner reveal opens",
    previewSound: "winner_window",
  },
  {
    key: "buttonTap",
    title: "Interface Button Clicks",
    description: "Soft UI click sound when navigating tabs and modals",
    previewSound: "button_tap",
  },
];

const getServerSoundPrefs = () => DEFAULT_SOUND_PREFERENCES;

export default function SoundSettingsPage() {
  const t = useTranslations();
  const prefs = useSyncExternalStore(
    subscribeSoundPreferences,
    getSoundPreferences,
    getServerSoundPrefs,
  );

  const updatePref = (patch: Partial<SoundPreferences>) => {
    const next = soundEffects.updatePreferences(patch);
    if (next.hapticsEnabled) {
      haptics.selection();
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("soundSettings")}
        subtitle="Audio cues, voice announcer & tactile haptics"
        fallbackHref="/settings"
      />

      {/* Master Audio Switch */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-2xl border border-border ${
                prefs.masterEnabled
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-surface-raised text-muted-foreground"
              }`}
            >
              {prefs.masterEnabled ? (
                <Volume2 className="h-5 w-5" />
              ) : (
                <VolumeX className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-sm font-black text-foreground">{t("sound")}</p>
              <p className="text-[11px] text-muted-foreground">
                Master toggle for all Bingo audio cues
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.masterEnabled}
            onClick={() => updatePref({ masterEnabled: !prefs.masterEnabled })}
            className={`relative h-7 w-12 rounded-full transition-colors ${
              prefs.masterEnabled ? "bg-emerald-500" : "bg-surface-raised border border-border"
            }`}
          >
            <span
              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                prefs.masterEnabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        {/* Haptic Feedback Switch */}
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-surface-raised text-primary dark:text-gold">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black text-foreground">{t("vibration")}</p>
              <p className="text-[11px] text-muted-foreground">
                Telegram haptic pulses on ball dabs, wins & alerts
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.hapticsEnabled}
            onClick={() => {
              const nextVal = !prefs.hapticsEnabled;
              soundEffects.updatePreferences({ hapticsEnabled: nextVal });
              if (nextVal) {
                haptics.impact("medium");
              }
            }}
            className={`relative h-7 w-12 rounded-full transition-colors ${
              prefs.hapticsEnabled ? "bg-amber-500" : "bg-surface-raised border border-border"
            }`}
          >
            <span
              className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                prefs.hapticsEnabled ? "left-[22px]" : "left-0.5"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Granular Sound Channels */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="px-4 py-3 bg-surface-raised/40">
          <h2 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Per-Event Sound Channels
          </h2>
        </div>

        {SOUND_EVENT_ITEMS.map((item) => {
          const enabled = prefs[item.key];
          return (
            <div
              key={item.key}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-opacity ${
                prefs.masterEnabled ? "opacity-100" : "opacity-50"
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-foreground">{item.title}</p>
                <p className="text-[10px] text-muted-foreground">{item.description}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(item.previewSound || item.previewVoiceText) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (item.previewSound) {
                        void soundEffects.playSound(item.previewSound, true);
                      } else if (item.previewVoiceText) {
                        soundEffects.speakPhrase(item.previewVoiceText, true);
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface-raised text-primary dark:text-gold hover:border-primary/40 transition-colors"
                    aria-label={`Preview ${item.title}`}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </button>
                )}

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  disabled={!prefs.masterEnabled}
                  onClick={() => updatePref({ [item.key]: !enabled })}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    enabled && prefs.masterEnabled
                      ? "bg-emerald-500"
                      : "bg-surface-raised border border-border"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      enabled ? "left-[21px]" : "left-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
