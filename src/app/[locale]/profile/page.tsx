"use client";

import React, { useState, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/navigation";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth } from "@/features/auth";
import { SecurityPasswordModal } from "@/features/auth";
import { useWalletQuery } from "@/features/wallet";
import {
  EditProfileModal,
  getSavedAvatarId,
  AVATAR_PRESETS,
} from "@/features/profile";
import { soundEffects } from "@/lib/audio/sound-effects";
import { haptics } from "@/lib/telegram/haptics";
import {
  DABBER_OPTIONS,
  getSelectedDabber,
  setSelectedDabber,
  type DabberOption,
} from "@/lib/theme/dabber-theme";
import { toast } from "sonner";
import { CURRENCY } from "@/lib/utils/money.util";
export default function ProfilePage() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  const { user: tgUser } = useTma();
  const { user, isLoading: isUserLoading, isAuthenticated, openAuthModal, logout } = useAuth();
  const { data: wallet } = useWalletQuery();

  const [soundEnabled, setSoundEnabled] = useState(() => !soundEffects.getMuted());
  const [selectedDabber, setSelectedDabberState] = useState<DabberOption>(() => getSelectedDabber());
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  // Modals
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [avatarId, setAvatarId] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id) {
      setAvatarId(getSavedAvatarId(user.id));
    }
  }, [user?.id]);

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

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    setIsLogoutConfirmOpen(false);
    haptics.notification("warning");
    await logout();
    setIsLoggingOut(false);
  };

  const balance = wallet?.balance ?? 0;
  const lockedBalance = wallet?.lockedBalance ?? 0;
  const activeAvatarPreset = avatarId ? AVATAR_PRESETS.find((p) => p.id === avatarId) : null;

  return (
    <div className="space-y-4 pb-24">
      {/* Profile Header */}
      {isUserLoading ? (
        <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm animate-pulse">
          <div className="h-16 w-16 rounded-2xl bg-surface-raised" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 rounded bg-surface-raised" />
            <div className="h-3 w-24 rounded bg-surface-raised" />
          </div>
        </div>
      ) : !isAuthenticated ? (
        <div className="flex flex-col items-center text-center gap-3 rounded-3xl border border-border bg-card p-6 shadow-sm transition-colors">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-800 to-indigo-600 text-3xl font-black text-white shadow-lg">
            👤
          </div>
          <div>
            <h2 className="text-base font-black text-foreground">Guest Player</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Sign in to customize your profile, set passwords & track stats
            </p>
          </div>
          <div className="flex items-center gap-2 w-full pt-1">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("login");
              }}
              className="flex-1 rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-black text-white dark:text-slate-950 shadow-md active:scale-95 transition"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("register");
              }}
              className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-foreground active:scale-95 transition"
            >
              Create Account
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm transition-colors">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setIsEditProfileOpen(true);
            }}
            className="relative group transition-transform active:scale-95"
            title="Change Avatar"
          >
            {activeAvatarPreset ? (
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr ${activeAvatarPreset.bgGradient} text-3xl shadow-lg shadow-purple-900/20 ring-2 ring-white/20`}
              >
                {activeAvatarPreset.emoji}
              </div>
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-800 via-indigo-600 to-amber-500 text-2xl font-black text-white shadow-lg shadow-amber-500/20 ring-2 ring-white/20">
                {user?.fullName?.[0] || tgUser?.first_name?.[0] || "P"}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-surface-raised border border-border text-[10px] text-foreground shadow">
              ✏️
            </span>
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <h2 className="truncate text-base font-black text-foreground">
                {user?.fullName || tgUser?.first_name || "Bingo Player"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setIsEditProfileOpen(true);
                }}
                className="text-[11px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
              >
                Edit Avatar
              </button>
            </div>
            <p className="truncate text-xs text-muted-foreground">
              {user?.phoneNumber || (tgUser?.username ? `@${tgUser.username}` : "Telegram Player")}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {user?.role && (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-700/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-amber-400 border border-purple-700/20">
                  {user.role === "ADMIN" ? "👑 Admin" : "🎮 Player"}
                </span>
              )}
              {user?.status && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                    user.status === "ACTIVE"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                  }`}
                >
                  {user.status === "ACTIVE" ? "✓ Active" : "⚠ Blocked"}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Account Details */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
          📋 {t("accountDetails") || "Account Details"}
        </h3>
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 rounded-xl bg-surface-raised p-3 border border-border/60">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-sm border border-border">
              👤
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Full Name
              </p>
              <p className="text-xs font-bold text-foreground truncate">
                {isUserLoading ? "..." : user?.fullName || "—"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-surface-raised p-3 border border-border/60">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-sm border border-border">
              📱
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                Phone Number
              </p>
              <p className="text-xs font-bold text-foreground truncate">
                {isUserLoading ? "..." : user?.phoneNumber || "—"}
              </p>
            </div>
          </div>
          {tgUser?.username && (
            <div className="flex items-center gap-3 rounded-xl bg-surface-raised p-3 border border-border/60">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-card text-sm border border-border">
                ✈️
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
                  Telegram Username
                </p>
                <p className="text-xs font-bold text-purple-700 dark:text-amber-400 truncate">
                  @{tgUser.username}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Wallet Snapshot */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            💰 {t("walletSnapshot") || "Wallet Snapshot"}
          </h3>
          <Link
            href="/wallet"
            className="text-[11px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
          >
            Open Wallet →
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-border bg-surface-raised p-3">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              {t("available") || "Available"}
            </span>
            <p className="mt-1 text-lg font-black text-emerald-600 dark:text-emerald-400">
              {balance.toLocaleString()} <span className="text-xs text-muted-foreground">{CURRENCY}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-surface-raised p-3">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">
              {t("locked") || "In-Game Hold"}
            </span>
            <p className="mt-1 text-lg font-black text-foreground">
              {lockedBalance.toLocaleString()} <span className="text-xs text-muted-foreground">{CURRENCY}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Security Section (Change / Set Password) */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          🔒 {t("security") || "Security"}
        </h3>
        <p className="text-[11px] text-muted-foreground">
          Manage your password and security credentials across devices.
        </p>

        {/* Change Password Button */}
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsPasswordModalOpen(true);
          }}
          className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-700/10 text-base text-purple-700 dark:text-amber-400">
              🔑
            </span>
            <div>
              <p className="text-xs font-bold text-foreground">
                {user?.hasPassword ? "Change Password" : "Set Account Password"}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {user?.hasPassword
                  ? "Update your login password"
                  : "Create password with phone OTP"}
              </p>
            </div>
          </div>
          <span className="text-xs text-muted-foreground">›</span>
        </button>

        {/* Telegram Link Status */}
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
              Connected
            </span>
          </div>
        )}
      </div>

      {/* Dabber Customization */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            🎨 {t("dabberColor")}
          </h3>
          <span className="text-[11px] font-bold text-foreground">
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
                    ? `${dabber.twBorder} bg-surface-raised shadow-md ring-2 ring-purple-600 dark:ring-amber-400`
                    : "border-border bg-surface-raised hover:border-amber-500/40"
                }`}
              >
                <div
                  className={`h-7 w-7 rounded-full shadow-inner transition-transform ${dabber.twBg} ${
                    isSelected ? "scale-110 ring-2 ring-white/60" : "opacity-80"
                  }`}
                />
                <span className="text-[10px] font-bold text-foreground">{dabber.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Language Switcher */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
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
                    ? "border-purple-700 bg-purple-700/10 text-purple-900 dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-400 ring-2 ring-purple-500/30 font-black"
                    : "border-border bg-surface-raised text-foreground hover:border-border"
                }`}
              >
                {lang.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preferences / Audio & Toggles */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3 transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          ⚙️ {t("settings")}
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
              soundEnabled ? "bg-purple-700 dark:bg-amber-500" : "bg-surface-muted border border-border"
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
        <div className="flex items-center justify-between border-t border-border pt-3">
          <div>
            <p className="text-xs font-bold text-foreground">{t("autoMark")}</p>
            <p className="text-[10px] text-muted-foreground">
              {user?.autoMarkGranted
                ? "Active on your account"
                : "Granted by game master or VIP status"}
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
      </div>

      {/* Support & Quick Hub */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm transition-colors">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
          💬 {t("support") || "Support & History"}
        </h3>
        <div className="space-y-2">
          <Link
            href="/support"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-700/10 text-xl text-purple-700 dark:text-amber-400">
              💬
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-foreground">{t("support")}</p>
              <p className="truncate text-[10px] text-muted-foreground">Get help & support tickets</p>
            </div>
          </Link>
          <Link
            href="/history"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-xl text-emerald-600 dark:text-emerald-400">
              🎟️
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-foreground">{t("gameHistory")}</p>
              <p className="truncate text-[10px] text-muted-foreground">Past rounds & win records</p>
            </div>
          </Link>
          <Link
            href="/leaderboard"
            onClick={() => haptics.selection()}
            className="flex items-center gap-3 rounded-2xl border border-border bg-surface-raised p-3 text-left transition hover:border-amber-500/40 active:scale-98"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-xl text-amber-600 dark:text-amber-400">
              🏆
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-foreground">{t("leaderboard")}</p>
              <p className="truncate text-[10px] text-muted-foreground">Podium & high ranks</p>
            </div>
          </Link>
        </div>
      </div>

      {/* Logout or Sign In Button */}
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
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="text-center">
              <span className="text-3xl">🚪</span>
              <h3 className="mt-2 text-base font-black text-foreground">Log Out Confirmation</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Are you sure you want to log out from this session?
              </p>
            </div>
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

      {/* Edit Profile Avatar Modal */}
      {user?.id && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          userId={user.id}
          currentFullName={user.fullName}
          currentAvatarId={avatarId}
          onAvatarChanged={(id) => setAvatarId(id)}
        />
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
