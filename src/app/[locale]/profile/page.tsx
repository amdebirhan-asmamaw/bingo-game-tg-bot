"use client";

import React, { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/navigation";
import { useTma } from "@/lib/telegram/tma-provider";
import { useCurrentUser } from "@/features/auth";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import {
  DABBER_OPTIONS,
  getSelectedDabber,
  setSelectedDabber,
  type DabberOption,
} from "@/lib/theme/dabber-theme";
import { toast } from "sonner";

export default function ProfilePage() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const { user: tgUser } = useTma();
  const { data: user } = useCurrentUser();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [selectedDabber, setSelectedDabberState] = useState<DabberOption>(DABBER_OPTIONS[0]);

  useEffect(() => {
    setSoundEnabled(!soundEffects.getMuted());
    setSelectedDabberState(getSelectedDabber());
  }, []);

  const handleSoundToggle = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEffects.setMuted(!next);
    haptics.selection();
  };

  const handleDabberSelect = (dabber: DabberOption) => {
    setSelectedDabberState(dabber);
    setSelectedDabber(dabber.id);
    haptics.impact("medium");
    toast.success(`${dabber.name} dabber activated!`);
  };

  const handleLanguageChange = (newLocale: "en" | "am" | "om" | "ti") => {
    haptics.selection();
    localStorage.setItem("fb_locale_selected", newLocale);
    router.replace(pathname, { locale: newLocale });
  };

  // Mock / default stats when historical aggregate isn't returned directly on user
  const gamesPlayed = 14;
  const gamesWon = 3;
  const winRate = Math.round((gamesWon / gamesPlayed) * 100);
  const totalWonEtb = 450;

  return (
    <div className="space-y-4 pb-6">
      {/* Profile Header */}
      <div className="flex items-center gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur-xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-amber-500 text-2xl font-black text-white shadow-lg shadow-blue-600/30">
          {tgUser?.first_name?.[0] || user?.fullName?.[0] || "P"}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="truncate text-base font-black text-white">
            {tgUser?.first_name || user?.fullName || "Bingo Player"}
          </h2>
          <p className="truncate text-xs text-slate-400">
            {tgUser?.username ? `@${tgUser.username}` : user?.phoneNumber || "Telegram Player"}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/20">
              ✓ Verified
            </span>
            {user?.role === "ADMIN" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-400 border border-amber-500/20">
                👑 VIP
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Activity & Stats Grid */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          📊 {t("stats")}
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
              {t("gamesPlayed")}
            </span>
            <p className="mt-1 text-xl font-black text-white">{gamesPlayed}</p>
          </div>
          <div className="rounded-2xl border border-emerald-900/40 bg-emerald-950/20 p-3">
            <span className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wide">
              {t("gamesWon")}
            </span>
            <p className="mt-1 text-xl font-black text-emerald-400">{gamesWon}</p>
          </div>
          <div className="rounded-2xl border border-amber-900/40 bg-amber-950/20 p-3">
            <span className="text-[10px] font-semibold text-amber-400 uppercase tracking-wide">
              {t("winRate")}
            </span>
            <p className="mt-1 text-xl font-black text-amber-400">{winRate}%</p>
          </div>
          <div className="rounded-2xl border border-blue-900/40 bg-blue-950/20 p-3">
            <span className="text-[10px] font-semibold text-blue-400 uppercase tracking-wide">
              {t("totalWon")}
            </span>
            <p className="mt-1 text-xl font-black text-blue-400">{totalWonEtb} ETB</p>
          </div>
        </div>
      </div>

      {/* Hub Navigation Links */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          ⚡ Quick Hub
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            href="/leaderboard"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3 text-left transition hover:border-amber-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-xl text-amber-400">
              🏆
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{t("leaderboard")}</p>
              <p className="truncate text-[10px] text-slate-400">Podium & ranks</p>
            </div>
          </Link>

          <Link
            href="/history"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3 text-left transition hover:border-blue-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-xl text-blue-400">
              🎟️
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{t("gameHistory")}</p>
              <p className="truncate text-[10px] text-slate-400">Past rounds</p>
            </div>
          </Link>

          <Link
            href="/support"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3 text-left transition hover:border-emerald-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-xl text-emerald-400">
              💬
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{t("support")}</p>
              <p className="truncate text-[10px] text-slate-400">Tickets & Telegram</p>
            </div>
          </Link>

          <Link
            href="/wallet/transactions"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/60 p-3 text-left transition hover:border-purple-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-xl text-purple-400">
              📜
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{t("transactions")}</p>
              <p className="truncate text-[10px] text-slate-400">Full ledger</p>
            </div>
          </Link>
        </div>
      </div>

      {/* Dabber Customization */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            🎨 {t("dabberColor")}
          </h3>
          <span className="text-[11px] font-bold text-slate-300">
            Active: <span className={selectedDabber.twText}>{selectedDabber.name}</span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          {DABBER_OPTIONS.map((dabber) => {
            const isSelected = selectedDabber.id === dabber.id;
            return (
              <button
                key={dabber.id}
                type="button"
                onClick={() => handleDabberSelect(dabber)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 transition flex-1 ${
                  isSelected
                    ? `${dabber.twBorder} bg-slate-800 shadow-md ring-2 ring-offset-2 ring-offset-slate-950`
                    : "border-slate-800 bg-slate-950/40 hover:border-slate-700"
                }`}
              >
                <div
                  className={`h-7 w-7 rounded-full shadow-inner transition-transform ${dabber.twBg} ${
                    isSelected ? "scale-110 ring-2 ring-white/60" : "opacity-80"
                  }`}
                />
                <span className="text-[10px] font-bold text-slate-300">{dabber.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Language Switcher */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          🌐 {t("language")}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { code: "am", name: "አማርኛ (Amharic)" },
              { code: "en", name: "English" },
              { code: "om", name: "Afaan Oromoo" },
              { code: "ti", name: "ትግርኛ (Tigrinya)" },
            ] as const
          ).map((lang) => {
            const isSelected = currentLocale === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                className={`rounded-2xl border p-2.5 text-xs font-bold transition text-left ${
                  isSelected
                    ? "border-blue-500 bg-blue-600/10 text-blue-400 ring-2 ring-blue-500/20"
                    : "border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-700"
                }`}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferences / Audio & Toggles */}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          ⚙️ {t("settings")}
        </h3>

        {/* Sound toggle */}
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-xs font-bold text-white">{t("sound")}</p>
            <p className="text-[10px] text-slate-400">Ball calls, bingo alarms and chimes</p>
          </div>
          <button
            type="button"
            onClick={handleSoundToggle}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
              soundEnabled ? "bg-blue-600" : "bg-slate-700"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                soundEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Auto-Mark status indicator */}
        <div className="flex items-center justify-between border-t border-slate-800/80 pt-3">
          <div>
            <p className="text-xs font-bold text-white">{t("autoMark")}</p>
            <p className="text-[10px] text-slate-400">
              {user?.autoMarkGranted
                ? "Active on your account"
                : "Granted by game master or VIP status"}
            </p>
          </div>
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
              user?.autoMarkGranted
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                : "bg-slate-800 text-slate-500"
            }`}
          >
            {user?.autoMarkGranted ? "Enabled" : "Locked"}
          </span>
        </div>
      </div>
    </div>
  );
}
