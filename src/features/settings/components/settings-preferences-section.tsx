"use client";

import React, { useState } from "react";
import {
  Bell,
  ChevronRight,
  Globe,
  Monitor,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Volume2,
  Zap,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import {
  persistArenaSortMode,
  readArenaSortMode,
} from "@/features/games/components/arena/arena-cartela-list";
import type { ArenaSortMode } from "@/features/games/components/called-ball-strip";
import {
  useFeatureSettingsQuery,
  useUpdateFeatureSettingsMutation,
} from "@/features/settings";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { DABBER_OPTIONS, setSelectedDabber } from "@/lib/theme/dabber-theme";
import { useSelectedDabber } from "@/lib/theme/use-selected-dabber";
import { useTheme } from "@/providers/theme-provider";

export function SettingsPreferencesSection() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const selectedDabber = useSelectedDabber();

  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { data: featureSettings } = useFeatureSettingsQuery();
  const updateFeatureMutation = useUpdateFeatureSettingsMutation();

  const [sortMode, setSortMode] = useState<ArenaSortMode>(readArenaSortMode);

  const handleSortModeChange = (mode: ArenaSortMode) => {
    haptics.selection();
    setSortMode(mode);
    persistArenaSortMode(mode);
  };

  const handleLanguageChange = (newLocale: string) => {
    haptics.selection();
    if (typeof window !== "undefined") {
      localStorage.setItem("fb_locale_selected", newLocale);
    }
    router.replace(pathname, { locale: newLocale as "en" | "am" | "om" | "ti" });
  };

  const handleToggleFeature = async (
    field: "autoMarkEnabled" | "autoBingoEnabled",
    granted: boolean,
    currentVal: boolean,
  ) => {
    haptics.selection();
    if (!isAuthenticated) {
      openAuthModal();
      return;
    }
    if (!granted) {
      toast.info(
        field === "autoMarkEnabled"
          ? "Auto-Mark is an admin-granted privilege for your account."
          : "Auto-Bingo is an admin-granted privilege for your account.",
      );
      return;
    }

    try {
      const res = await updateFeatureMutation.mutateAsync({ [field]: !currentVal });
      haptics.notification("success");
      const serverMsg = (res as { message?: string } | null)?.message;
      if (serverMsg) toast.success(serverMsg);
    } catch (err) {
      const errMsg = err instanceof Error && err.message ? err.message : t("cancel");
      toast.error(errMsg);
    }
  };

  const autoMarkGranted = featureSettings?.autoMarkGranted ?? user?.autoMarkGranted ?? false;
  const autoMarkEnabled = featureSettings?.autoMarkEnabled ?? user?.autoMarkEnabled ?? false;
  const autoBingoGranted = featureSettings?.autoBingoGranted ?? user?.autoBingoGranted ?? false;
  const autoBingoEnabled = featureSettings?.autoBingoEnabled ?? user?.autoBingoEnabled ?? false;

  return (
    <div className="space-y-3">
      {/* Gameplay Automation */}
      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Gameplay Automation
          </h3>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-extrabold text-foreground">{t("autoMark")}</p>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase ${
                  autoMarkGranted
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-surface-raised text-muted-foreground"
                }`}
              >
                {autoMarkGranted ? "Granted" : "Locked"}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Automatically dab called numbers on your live cartelas
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoMarkGranted && autoMarkEnabled}
            disabled={updateFeatureMutation.isPending}
            onClick={() => void handleToggleFeature("autoMarkEnabled", autoMarkGranted, autoMarkEnabled)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              autoMarkGranted && autoMarkEnabled
                ? "bg-emerald-500"
                : "border border-border bg-surface-raised"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                autoMarkGranted && autoMarkEnabled ? "left-[21px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-xs font-extrabold text-foreground">{t("autoBingo")}</p>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase ${
                  autoBingoGranted
                    ? "bg-amber-500/15 text-amber-500"
                    : "bg-surface-raised text-muted-foreground"
                }`}
              >
                {autoBingoGranted ? "Granted" : "Locked"}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">
              Submit BINGO claim automatically when a winning pattern completes
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoBingoGranted && autoBingoEnabled}
            disabled={updateFeatureMutation.isPending}
            onClick={() => void handleToggleFeature("autoBingoEnabled", autoBingoGranted, autoBingoEnabled)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              autoBingoGranted && autoBingoEnabled
                ? "bg-amber-500"
                : "border border-border bg-surface-raised"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                autoBingoGranted && autoBingoEnabled ? "left-[21px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        <div className="px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-primary dark:text-gold" />
              <span className="text-xs font-extrabold text-foreground">{t("cartelaSortMode")}</span>
            </div>
            <span className="text-[10px] text-muted-foreground">Live 2-Column Grid</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "smart", label: t("arena.sort.smart") },
                { id: "lines", label: t("arena.sort.lines") },
                { id: "manual", label: t("arena.sort.manual") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSortModeChange(opt.id)}
                className={`rounded-xl border py-2 text-[11px] font-bold transition-colors ${
                  sortMode === opt.id
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-[#F5C542]"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Audio, Alerts & Appearance */}
      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Palette className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Audio, Alerts & Appearance
          </h3>
        </div>

        <Link
          href="/settings/sound"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("soundSettings")}</p>
              <p className="text-[10px] text-muted-foreground">Master switch, per-event cues & vibration</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/settings/notifications"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("notificationPreferences")}</p>
              <p className="text-[10px] text-muted-foreground">Live push mode & in-app alert channels</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <div className="px-4 py-3 space-y-2">
          <span className="text-xs font-bold text-foreground">{t("theme")}</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: "light", label: t("themeLight"), Icon: Sun },
                { id: "dark", label: t("themeDark"), Icon: Moon },
                { id: "system", label: t("themeSystem"), Icon: Monitor },
              ] as const
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setTheme(id);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-bold transition-colors ${
                  theme === id
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-[#F5C542]"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">{t("dabberColor")}</span>
            <span className="text-[10px] font-semibold text-muted-foreground">{selectedDabber.name}</span>
          </div>
          <div className="flex items-center gap-2.5">
            {DABBER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSelectedDabber(opt.id);
                }}
                style={{ backgroundColor: opt.hex }}
                className={`h-8 w-8 rounded-full transition-transform ${
                  selectedDabber.id === opt.id
                    ? "scale-110 ring-2 ring-amber-400 ring-offset-2 ring-offset-card"
                    : "opacity-75 hover:opacity-100"
                }`}
                aria-label={opt.name}
              />
            ))}
          </div>
        </div>

        <div className="px-4 py-3 space-y-2">
          <div className="flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("language")}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { code: "en", label: "English" },
              { code: "am", label: "አማርኛ" },
              { code: "om", label: "Afaan Oromoo" },
              { code: "ti", label: "ትግርኛ" },
            ].map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                className={`rounded-xl border py-2 text-xs font-bold transition-colors ${
                  currentLocale === lang.code
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-[#F5C542]"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
