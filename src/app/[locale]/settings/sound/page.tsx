"use client";

import React, { useEffect, useState } from "react";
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
  key: "ballCalled" | "gameStart" | "voiceAnnouncerEnabled" | "cardDab" | "winnerWindow" | "validBingo";
  titleKey: string;
  descKey: string;
  previewSound?: BingoSoundName;
}

const SOUND_EVENT_ITEMS: SoundToggleItem[] = [
  {
    key: "ballCalled",
    titleKey: "soundBallCalledTitle",
    descKey: "soundBallCalledDesc",
    previewSound: "ball_called",
  },
  {
    key: "gameStart",
    titleKey: "soundGameStartTitle",
    descKey: "soundGameStartDesc",
    previewSound: "game_start",
  },
  {
    key: "voiceAnnouncerEnabled",
    titleKey: "soundVoiceCallerTitle",
    descKey: "soundVoiceCallerDesc",
  },
  {
    key: "cardDab",
    titleKey: "soundCardDabTitle",
    descKey: "soundCardDabDesc",
    previewSound: "card_dab",
  },
  {
    key: "winnerWindow",
    titleKey: "soundWinnerWindowTitle",
    descKey: "soundWinnerWindowDesc",
    previewSound: "winner_window",
  },
  {
    key: "validBingo",
    titleKey: "soundValidBingoTitle",
    descKey: "soundValidBingoDesc",
    previewSound: "bingo_valid",
  },
];

export default function SoundSettingsPage() {
  const t = useTranslations();
  const [prefs, setPrefs] = useState<SoundPreferences>(DEFAULT_SOUND_PREFERENCES);

  useEffect(() => {
    setPrefs(getSoundPreferences());
    return subscribeSoundPreferences(setPrefs);
  }, []);

  const updatePref = (patch: Partial<SoundPreferences>) => {
    const next = soundEffects.updatePreferences(patch);
    setPrefs(next);
    if (next.hapticsEnabled) {
      haptics.selection();
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <SubpageHeader
        title={t("soundSettings")}
        subtitle={t("soundSettingsSubtitle")}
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
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-sm font-black text-foreground">{t("sound")}</p>
              <p className="text-[11px] text-muted-foreground">{t("soundMasterDesc")}</p>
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
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-black text-foreground">{t("vibration")}</p>
              <p className="text-[11px] text-muted-foreground">{t("soundHapticsDesc")}</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={prefs.hapticsEnabled}
            onClick={() => {
              const nextVal = !prefs.hapticsEnabled;
              const updated = soundEffects.updatePreferences({ hapticsEnabled: nextVal });
              setPrefs(updated);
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
            {t("soundChannelsTitle")}
          </h2>
        </div>

        {SOUND_EVENT_ITEMS.map((item) => {
          const enabled = prefs[item.key];
          const label = t(item.titleKey);
          return (
            <div
              key={item.key}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 transition-opacity ${
                prefs.masterEnabled ? "opacity-100" : "opacity-50"
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-foreground">{label}</p>
                <p className="text-[10px] text-muted-foreground">{t(item.descKey)}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.previewSound && (
                  <button
                    type="button"
                    onClick={() => void soundEffects.playSound(item.previewSound!, true)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-surface-raised text-primary dark:text-gold hover:border-primary/40 transition-colors"
                    aria-label={t("soundPreviewLabel", { name: label })}
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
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
