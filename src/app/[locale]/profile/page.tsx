"use client";

import React, { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { useTma } from "@/lib/telegram/tma-provider";
import { useCurrentUser } from "@/features/auth";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

export default function ProfilePage() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const { user: tgUser } = useTma();
  const { data: user } = useCurrentUser();

  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    setSoundEnabled(!soundEffects.getMuted());
  }, []);

  const handleSoundToggle = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEffects.setMuted(!next);
    haptics.selection();
  };

  const handleLanguageChange = (newLocale: "en" | "am" | "om" | "ti") => {
    haptics.selection();
    const successMsg = `Language set to ${newLocale.toUpperCase()}`;
    toast.success(successMsg);
    router.replace(pathname, { locale: newLocale });
  };

  return (
    <div className="space-y-4">
      {/* Profile Header */}
      <div className="flex items-center gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 backdrop-blur-xl">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-2xl font-black text-white shadow-lg shadow-blue-600/30">
          {tgUser?.first_name?.[0] || user?.fullName?.[0] || "P"}
        </div>
        <div>
          <h2 className="text-base font-black text-white">
            {tgUser?.first_name || user?.fullName || "Bingo Player"}
          </h2>
          <p className="text-xs text-slate-400">
            {tgUser?.username ? `@${tgUser.username}` : user?.phoneNumber || "Telegram Player"}
          </p>
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
            ✓ Verified Account
          </span>
        </div>
      </div>

      {/* Language Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          {t("language")}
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
                className={`rounded-xl border p-2.5 text-xs font-bold transition text-left ${
                  isSelected
                    ? "border-blue-500 bg-blue-600/10 text-blue-400 ring-2 ring-blue-500/20"
                    : "border-slate-800 bg-slate-800/40 text-slate-300 hover:border-slate-700"
                }`}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferences / Toggles */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {t("settings")}
        </h3>

        {/* Sound toggle */}
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-xs font-bold text-white">{t("sound")}</p>
            <p className="text-[10px] text-slate-400">Ball calls and game chimes</p>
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

        {/* Auto-Mark feature indicator */}
        <div className="flex items-center justify-between border-t border-slate-800/80 pt-3">
          <div>
            <p className="text-xs font-bold text-white">{t("autoMark")}</p>
            <p className="text-[10px] text-slate-400">
              {user?.autoMarkGranted
                ? "Active on your account"
                : "Granted by game master / VIP privilege"}
            </p>
          </div>
          <span
            className={`text-xs font-bold ${
              user?.autoMarkGranted ? "text-emerald-400" : "text-slate-500"
            }`}
          >
            {user?.autoMarkGranted ? "Enabled" : "Locked"}
          </span>
        </div>
      </div>
    </div>
  );
}
