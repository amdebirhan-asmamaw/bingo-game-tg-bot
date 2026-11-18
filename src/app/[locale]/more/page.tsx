"use client";

import React, { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/navigation";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth, SecurityPasswordModal } from "@/features/auth";
import { useWalletQuery } from "@/features/wallet";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import { useTheme, type ThemeMode } from "@/providers/theme-provider";
import { getSavedAvatarId, AVATAR_PRESETS } from "@/features/profile";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export default function MorePage() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const { theme, setTheme, resolvedTheme } = useTheme();
  const { user: tgUser } = useTma();
  const { user, isAuthenticated, isLoading: isUserLoading, openAuthModal, logout } = useAuth();
  const { data: wallet } = useWalletQuery();

  const [soundEnabled, setSoundEnabled] = useState(() => !soundEffects.getMuted());
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [sortMode, setSortMode] = useState<"smart" | "lines">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("fb_cartela_sort_mode") as "smart" | "lines") || "smart";
    }
    return "smart";
  });

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [avatarId, setAvatarId] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id) {
      setAvatarId(getSavedAvatarId(user.id));
    }
  }, [user?.id]);

  const activeAvatar = AVATAR_PRESETS.find((a) => a.id === avatarId) || AVATAR_PRESETS[0];

  const handleSoundToggle = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEffects.setMuted(!next);
    haptics.selection();
  };

  const handleSortModeChange = (mode: "smart" | "lines") => {
    haptics.selection();
    setSortMode(mode);
    if (typeof window !== "undefined") {
      localStorage.setItem("fb_cartela_sort_mode", mode);
    }
  };

  const handleLanguageChange = (newLocale: string) => {
    haptics.selection();
    router.replace(pathname, { locale: newLocale });
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    haptics.notification("warning");
    try {
      await logout();
      router.replace("/play");
    } catch {
      toast.error("Failed to log out");
    } finally {
      setIsLoggingOut(false);
      setIsLogoutConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 pt-2">
      {/* 1. Profile Quick Card */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <Link
          href="/profile"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-raised text-3xl shadow-inner border border-border">
              {activeAvatar?.emoji || "👤"}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-base font-black text-foreground">
                  {isUserLoading ? "..." : user?.fullName || "Player"}
                </h2>
                {user?.status === "ACTIVE" && (
                  <span className="rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    ✓
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {user?.phoneNumber || (tgUser?.username ? `@${tgUser.username}` : "Telegram User")}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-[10px] font-bold text-amber-500">
                  Balance: {(wallet?.balance ?? 0).toLocaleString()} ETB
                </span>
              </div>
            </div>
          </div>
          <span className="text-lg font-bold text-muted-foreground">›</span>
        </Link>
      </div>

      {/* 2. Theme & Appearance (Dark vs Warm Casino Light) */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            🎨 Theme & Appearance
          </h3>
          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
            Active: {resolvedTheme === "dark" ? "Casino Dark" : "Warm Casino Light"}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "dark", label: "🌙 Dark", sub: "Casino Night" },
              { id: "light", label: "☀️ Warm Light", sub: "Casino Cream" },
              { id: "system", label: "⚡ Auto", sub: "Telegram Sync" },
            ] as const
          ).map((opt) => {
            const isSelected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setTheme(opt.id);
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center transition active:scale-95 ${
                  isSelected
                    ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-400 font-black shadow-sm ring-2 ring-amber-500/30"
                    : "border-border bg-surface-raised text-foreground hover:border-amber-500/40"
                }`}
              >
                <span className="text-xs font-bold">{opt.label}</span>
                <span className="text-[9px] text-muted-foreground">{opt.sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Language Selection */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          🌐 {t("language")}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            { code: "am", name: "አማርኛ (Amharic)" },
            { code: "en", name: "English" },
            { code: "om", name: "Afaan Oromoo" },
            { code: "ti", name: "ትግርኛ (Tigrinya)" },
          ].map((lang) => {
            const isSelected = currentLocale === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleLanguageChange(lang.code)}
                className={`rounded-2xl border p-2.5 text-xs font-bold transition text-left active:scale-95 ${
                  isSelected
                    ? "border-purple-600 bg-purple-600/10 text-purple-900 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-400 ring-2 ring-purple-500/30 font-black"
                    : "border-border bg-surface-raised text-foreground hover:border-border"
                }`}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Audio & Haptics */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          🔔 Sound & Feedback
        </h3>
        {/* Sound toggle */}
        <div className="flex items-center justify-between py-1">
          <div>
            <p className="text-xs font-bold text-foreground">{t("sound")}</p>
            <p className="text-[10px] text-muted-foreground">Ball calls, bingo alarms and chimes</p>
          </div>
          <button
            type="button"
            onClick={handleSoundToggle}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
              soundEnabled ? "bg-purple-600 dark:bg-amber-500" : "bg-surface-muted border border-border"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                soundEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        {/* Haptics toggle */}
        <div className="flex items-center justify-between border-t border-border pt-3">
          <div>
            <p className="text-xs font-bold text-foreground">{t("vibration")}</p>
            <p className="text-[10px] text-muted-foreground">Tactile feedback on dabs and ball calls</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setHapticsEnabled(!hapticsEnabled);
              haptics.selection();
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
              hapticsEnabled ? "bg-purple-600 dark:bg-amber-500" : "bg-surface-muted border border-border"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                hapticsEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>

      {/* 5. In-Game VIP Assist (Auto-Mark & Auto-Bingo) */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          ⚡ In-Game VIP Assist
        </h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-foreground">{t("autoMark")}</p>
            <p className="text-[10px] text-muted-foreground">
              {user?.autoMarkGranted ? "Granted for your account" : "VIP or Game Master pass required"}
            </p>
          </div>
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded-full ${
              user?.autoMarkGranted
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                : "bg-surface-raised text-muted-foreground border border-border"
            }`}
          >
            {user?.autoMarkGranted ? "Enabled" : "Locked"}
          </span>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3">
          <div>
            <p className="text-xs font-bold text-foreground">{t("autoBingo")}</p>
            <p className="text-[10px] text-muted-foreground">
              Automatically claim BINGO the instant a winning pattern is completed
            </p>
          </div>
          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-surface-raised text-muted-foreground border border-border">
            VIP Only
          </span>
        </div>
      </div>

      {/* 6. Cartela Sort Mode Preference */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            🎴 In-Game Cartela Sorting
          </h3>
          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
            {sortMode === "smart" ? "By Numbers Left" : "By Lines Completed"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleSortModeChange("smart")}
            className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center transition active:scale-95 ${
              sortMode === "smart"
                ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-400 font-black ring-2 ring-amber-500/30"
                : "border-border bg-surface-raised text-foreground"
            }`}
          >
            <span className="text-xs font-bold">🎯 Smart (Remaining)</span>
            <span className="text-[9px] text-muted-foreground">1-Away cards float to the top</span>
          </button>
          <button
            type="button"
            onClick={() => handleSortModeChange("lines")}
            className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 text-center transition active:scale-95 ${
              sortMode === "lines"
                ? "border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-400 font-black ring-2 ring-amber-500/30"
                : "border-border bg-surface-raised text-foreground"
            }`}
          >
            <span className="text-xs font-bold">📏 By Lines</span>
            <span className="text-[9px] text-muted-foreground">Cards with most lines first</span>
          </button>
        </div>
      </div>

      {/* 7. Security Section */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          🔒 {t("security")}
        </h3>
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsPasswordModalOpen(true);
          }}
          className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/10 text-base text-purple-500">
              🔑
            </span>
            <div>
              <p className="text-xs font-bold text-foreground">
                {user?.hasPassword ? "Change Password" : "Set Account Password"}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Manage login credentials across devices
              </p>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">›</span>
        </button>

        {user?.telegramId && (
          <div className="flex items-center justify-between rounded-xl bg-surface-raised p-3 border border-border">
            <div className="flex items-center gap-2.5">
              <span className="text-base">✈️</span>
              <div>
                <p className="text-xs font-bold text-foreground">Telegram Linked</p>
                <p className="text-[10px] text-muted-foreground">Connected to your Telegram account</p>
              </div>
            </div>
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
              Linked
            </span>
          </div>
        )}
      </div>

      {/* 8. Support, Terms & Legal */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-2 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
          💬 Support & Legal
        </h3>
        <a
          href="https://t.me/FriendsBingoOfficialSupport"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => haptics.selection()}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-base text-blue-500">
            ✈️
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">Telegram Support</p>
            <p className="text-[10px] text-muted-foreground">@FriendsBingoOfficialSupport</p>
          </div>
          <span className="text-xs text-muted-foreground">↗</span>
        </a>

        <a
          href="tel:+251911000000"
          onClick={() => haptics.selection()}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-base text-emerald-500">
            📞
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">Official Phone Hotline</p>
            <p className="text-[10px] text-muted-foreground">+251 911 000 000</p>
          </div>
          <span className="text-xs text-muted-foreground">↗</span>
        </a>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsTermsOpen(true);
          }}
          className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-base text-amber-500">
            📜
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-foreground">Terms & Conditions</p>
            <p className="text-[10px] text-muted-foreground">Game rules, fairness & policies</p>
          </div>
          <span className="text-xs text-muted-foreground">›</span>
        </button>
      </div>

      {/* 9. App Info & Version Card */}
      <div className="rounded-2xl border border-border bg-surface-raised p-3 text-center transition-colors">
        <p className="text-xs font-black text-foreground">FRIENDS BINGO MINI APP</p>
        <p className="text-[10px] text-muted-foreground">Version 1.0.0 • Verified Fair Gaming</p>
      </div>

      {/* 10. Logout or Sign In Button */}
      {isUserLoading ? (
        <div className="h-12 w-full animate-pulse rounded-2xl bg-card border border-border" />
      ) : isAuthenticated ? (
        <button
          type="button"
          onClick={() => {
            haptics.notification("warning");
            setIsLogoutConfirmOpen(true);
          }}
          disabled={isLoggingOut}
          className="w-full rounded-2xl border border-rose-500/40 bg-rose-500/10 py-3.5 text-sm font-black text-rose-500 transition hover:bg-rose-500/20 active:scale-95 disabled:opacity-50"
        >
          {isLoggingOut ? "Logging out..." : "🚪 Log Out"}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            openAuthModal("guest_prompt");
          }}
          className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3.5 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
        >
          🔑 Sign In / Create Account
        </button>
      )}

      {/* Logout Confirmation Dialog */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-0">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4 text-center">
            <span className="text-3xl">🚪</span>
            <h3 className="text-base font-black text-foreground">Log Out Confirmation</h3>
            <p className="text-xs text-muted-foreground">
              Are you sure you want to end your current session?
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-muted-foreground hover:bg-surface-raised"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="flex-1 rounded-2xl bg-rose-600 py-3 text-xs font-black text-white hover:bg-rose-500"
              >
                Yes, Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms & Conditions Dialog */}
      {isTermsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-0">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-black text-foreground">Terms & Conditions</h3>
              <button
                type="button"
                onClick={() => setIsTermsOpen(false)}
                className="text-xs font-bold text-muted-foreground p-1 hover:text-foreground"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto text-xs text-muted-foreground space-y-3 pr-1">
              <p className="font-bold text-foreground">1. General Overview</p>
              <p>
                Friends Bingo is a certified real-time multiplayer bingo entertainment platform. All
                draws are conducted via cryptographically secure pseudo-random number generators (PRNG).
              </p>
              <p className="font-bold text-foreground">2. Game Fairness & Claims</p>
              <p>
                A player must submit a BINGO claim before the next ball is drawn. In the event of
                multiple simultaneous claims on the same ball, the prize pool is distributed equally.
              </p>
              <p className="font-bold text-foreground">3. Deposits & Withdrawals</p>
              <p>
                Deposits and withdrawals are processed via official Ethiopian payment channels including
                Telebirr and CBE Birr. Accounts suspected of fraudulent activity are subject to review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsTermsOpen(false)}
              className="w-full rounded-2xl bg-amber-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              I Understand
            </button>
          </div>
        </div>
      )}

      {/* Security Password Modal */}
      <SecurityPasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        hasPassword={user?.hasPassword ?? true}
      />
    </div>
  );
}
