"use client";

import React, { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/navigation";
import {
  Bell,
  ChevronRight,
  FileText,
  Globe,
  HeadphonesIcon,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  User as UserIcon,
  Volume2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-context";
import { SecurityPasswordModal } from "@/features/auth/components/security-password-modal";
import { useWalletQuery } from "@/features/wallet";
import {
  useFeatureSettingsQuery,
  useSupportConfigQuery,
  useUpdateFeatureSettingsMutation,
} from "@/features/settings";
import { getSavedAvatarId, AVATAR_PRESETS } from "@/features/profile";
import { useTheme } from "@/providers/theme-provider";
import { haptics } from "@/lib/telegram/haptics";
import { getSelectedDabber, setSelectedDabber, DABBER_OPTIONS } from "@/lib/theme/dabber-theme";
import { CURRENCY } from "@/lib/utils/money.util";

export function SettingsView() {
  const t = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();

  const { user, isAuthenticated, isLoading: isUserLoading, openAuthModal, logout } = useAuth();
  const { data: wallet } = useWalletQuery();
  const { data: featureSettings } = useFeatureSettingsQuery();
  const updateFeatureMutation = useUpdateFeatureSettingsMutation();
  const { data: supportConfig } = useSupportConfigQuery();

  const [sortMode, setSortMode] = useState<"smart" | "lines">(() => {
    if (typeof window !== "undefined") {
      return (localStorage.getItem("fb_cartela_sort_mode") as "smart" | "lines") || "smart";
    }
    return "smart";
  });
  const [dabberId, setDabberId] = useState<string>(() => getSelectedDabber().id);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const avatarId = user?.id ? getSavedAvatarId(user.id) : null;
  const activeAvatar = AVATAR_PRESETS.find((a) => a.id === avatarId) || AVATAR_PRESETS[0];

  const handleSortModeChange = (mode: "smart" | "lines") => {
    haptics.selection();
    setSortMode(mode);
    if (typeof window !== "undefined") {
      localStorage.setItem("fb_cartela_sort_mode", mode);
    }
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
      const lockedMsg =
        field === "autoMarkEnabled"
          ? "Auto-Mark is an admin-granted privilege for your account."
          : "Auto-Bingo is an admin-granted privilege for your account.";
      toast.info(lockedMsg);
      return;
    }

    try {
      await updateFeatureMutation.mutateAsync({ [field]: !currentVal });
      const okMsg = "Gameplay automation updated";
      toast.success(okMsg);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to update setting";
      toast.error(errMsg);
    }
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    haptics.notification("warning");
    try {
      await logout();
      router.replace("/play");
    } catch {
      const logoutErrMsg = "Failed to log out";
      toast.error(logoutErrMsg);
    } finally {
      setIsLoggingOut(false);
      setIsLogoutConfirmOpen(false);
    }
  };

  const autoMarkGranted =
    featureSettings?.autoMarkGranted ?? user?.autoMarkGranted ?? false;
  const autoMarkEnabled =
    featureSettings?.autoMarkEnabled ?? user?.autoMarkEnabled ?? false;
  const autoBingoGranted =
    featureSettings?.autoBingoGranted ?? user?.autoBingoGranted ?? false;
  const autoBingoEnabled =
    featureSettings?.autoBingoEnabled ?? user?.autoBingoEnabled ?? false;

  return (
    <div className="space-y-4 pb-24">
      {/* 1. Profile Summary Link Card */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm">
        <Link
          href="/profile"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface-raised text-2xl">
              {activeAvatar?.emoji || <UserIcon className="h-6 w-6 text-muted-foreground" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-black text-foreground">
                  {isUserLoading
                    ? "..."
                    : isAuthenticated
                      ? user?.fullName || "Player"
                      : "Guest Player"}
                </h2>
                {isAuthenticated && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-500">
                    Verified
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {isAuthenticated
                  ? user?.phoneNumber || user?.phone || (user?.telegramUsername ? `@${user.telegramUsername}` : `@${user?.username || "player"}`)
                  : "Sign in to sync wallet & settings"}
              </p>
              {isAuthenticated && wallet && (
                <p className="mt-0.5 text-[11px] font-bold text-primary dark:text-gold tabular-nums">
                  {Number(wallet.balance || 0).toLocaleString()} {CURRENCY} •{" "}
                  {wallet.bonusCartelas || 0} {t("bonusCartelas")}
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
      </div>

      {/* 2. Gameplay Automation */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Gameplay Automation
          </h3>
        </div>

        {/* Auto-Mark */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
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
            onClick={() =>
              void handleToggleFeature("autoMarkEnabled", autoMarkGranted, autoMarkEnabled)
            }
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              autoMarkGranted && autoMarkEnabled
                ? "bg-emerald-500"
                : "bg-surface-raised border border-border"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                autoMarkGranted && autoMarkEnabled ? "left-[21px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        {/* Auto-Bingo */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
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
              Submit BINGO claim automatically the moment a winning pattern completes
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoBingoGranted && autoBingoEnabled}
            disabled={updateFeatureMutation.isPending}
            onClick={() =>
              void handleToggleFeature("autoBingoEnabled", autoBingoGranted, autoBingoEnabled)
            }
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              autoBingoGranted && autoBingoEnabled
                ? "bg-amber-500"
                : "bg-surface-raised border border-border"
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                autoBingoGranted && autoBingoEnabled ? "left-[21px]" : "left-0.5"
              }`}
            />
          </button>
        </div>

        {/* Cartela Sort Mode */}
        <div className="px-4 py-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-primary dark:text-gold" />
              <span className="text-xs font-extrabold text-foreground">
                {t("cartelaSortMode")}
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground">During Live Rounds</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: "smart", label: "Smart 1-Away" },
                { id: "lines", label: "Most Lines Left" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSortModeChange(opt.id)}
                className={`rounded-xl border py-2 text-[11px] font-bold transition-colors ${
                  sortMode === opt.id
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Preferences Sub-Pages & Theme / Language / Dabber */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Palette className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Audio, Alerts & Appearance
          </h3>
        </div>

        <Link
          href="/settings/sound"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("soundSettings")}</p>
              <p className="text-[10px] text-muted-foreground">
                Master switch, per-event cues & vibration
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/settings/notifications"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">
                {t("notificationPreferences")}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Live push mode & in-app alert channels
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        {/* Theme Switcher */}
        <div className="px-4 py-3.5 space-y-2">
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
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Dabber Color */}
        <div className="px-4 py-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">{t("dabberColor")}</span>
            <span className="text-[10px] font-semibold text-muted-foreground">
              {DABBER_OPTIONS.find((d) => d.id === dabberId)?.name || "Emerald"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            {DABBER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSelectedDabber(opt.id);
                  setDabberId(opt.id);
                }}
                style={{ backgroundColor: opt.hex }}
                className={`h-8 w-8 rounded-full transition-transform ${
                  dabberId === opt.id
                    ? "scale-110 ring-2 ring-offset-2 ring-amber-400 ring-offset-card"
                    : "opacity-75 hover:opacity-100"
                }`}
                aria-label={opt.name}
              />
            ))}
          </div>
        </div>

        {/* Language */}
        <div className="px-4 py-3.5 space-y-2">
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
                    ? "border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300"
                    : "border-border bg-surface-raised text-muted-foreground"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4. Account, History & Support Links */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Account, Security & Support
          </h3>
        </div>

        <Link
          href="/history"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <History className="h-4 w-4 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("gameHistory")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/leaderboard"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <Trophy className="h-4 w-4 text-amber-500" />
            <span className="text-xs font-bold text-foreground">{t("leaderboard")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/cartelas"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-4 w-4 text-purple-700 dark:text-amber-400" />
            <span className="text-xs font-bold text-foreground">{t("cartelas")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        {isAuthenticated && (
          <>
            <Link
              href="/profile/sessions"
              onClick={() => haptics.selection()}
              className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="h-4 w-4 text-primary dark:text-gold" />
                <span className="text-xs font-bold text-foreground">
                  {t("activeSessions")}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>

            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setIsPasswordModalOpen(true);
              }}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-surface-raised/50"
            >
              <div className="flex items-center gap-3">
                <Lock className="h-4 w-4 text-primary dark:text-gold" />
                <span className="text-xs font-bold text-foreground">
                  {user?.hasPassword ? "Change Account Password" : "Set Account Password"}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </>
        )}

        <Link
          href="/support"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <HeadphonesIcon className="h-4 w-4 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("contactSupport")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsTermsOpen(true);
          }}
          className="flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <FileText className="h-4 w-4 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("termsConditions")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>

      {/* 5. Sign In / Log Out Button */}
      {isAuthenticated ? (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsLogoutConfirmOpen(true);
          }}
          disabled={isLoggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3.5 text-xs font-black text-rose-500 hover:bg-rose-500/15 active:scale-[0.99] transition-all"
        >
          <LogOut className="h-4 w-4" />
          <span>{isLoggingOut ? "Logging out..." : "Log Out Session"}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            openAuthModal();
          }}
          className="w-full rounded-2xl bg-amber-500 py-3.5 text-xs font-black text-slate-950 shadow-md hover:bg-amber-400 active:scale-[0.99]"
        >
          Sign In / Create Account
        </button>
      )}

      {/* Logout Confirmation */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4 text-center">
            <h3 className="text-base font-black text-foreground">End Current Session?</h3>
            <p className="text-xs text-muted-foreground">
              You can sign back in anytime with your phone or Telegram account.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(false)}
                className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-muted-foreground"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmLogout()}
                className="flex-1 rounded-2xl bg-rose-600 py-3 text-xs font-black text-white hover:bg-rose-500"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Terms Dialog */}
      {isTermsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="flex max-h-[85vh] w-full max-w-md flex-col rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-black text-foreground">{t("termsConditions")}</h3>
              <button
                type="button"
                onClick={() => setIsTermsOpen(false)}
                className="rounded-lg p-1 text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto pr-1 text-xs text-muted-foreground">
              {supportConfig?.termsBody ? (
                <p className="whitespace-pre-line">{supportConfig.termsBody}</p>
              ) : (
                <>
                  <p className="font-bold text-foreground">1. Fair Draw Guarantee</p>
                  <p>
                    Friends Bingo runs verified server-authoritative draws. BINGO claims must be
                    received within the active winner window; simultaneous valid claims split the
                    prize pool evenly.
                  </p>
                  <p className="font-bold text-foreground">2. Deposits & Withdrawals</p>
                  <p>
                    Deposits and payouts use supported Ethiopian payment channels (Telebirr, CBE
                    and configured providers). Duplicate receipt references and abusive automation
                    are rejected server-side.
                  </p>
                  <p className="font-bold text-foreground">3. Security & Account Conduct</p>
                  <p>
                    Players must protect account passwords and OTP codes. Suspended or blocked
                    accounts cannot place entries or withdraw until reviewed by house support.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsTermsOpen(false)}
              className="w-full rounded-2xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400"
            >
              I Understand
            </button>
          </div>
        </div>
      )}

      <SecurityPasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        hasPassword={user?.hasPassword ?? true}
      />
    </div>
  );
}
