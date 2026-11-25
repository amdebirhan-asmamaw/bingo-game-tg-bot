"use client";

import React, { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useRouter, usePathname, Link } from "@/i18n/navigation";
import {
  Bell,
  ChevronRight,
  Crown,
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
import { useAppDisplayConfigQuery } from "@/features/games";
import {
  SORT_MAX_REMAINS_KEY,
  SORT_STORAGE_KEY,
  type SortMode,
} from "@/features/games/components/arena/arena-cartela-list";
import {
  useFeatureSettingsQuery,
  useSupportConfigQuery,
  useUpdateFeatureSettingsMutation,
} from "@/features/settings";
import { getSavedAvatarId, AVATAR_PRESETS, getUserInitials } from "@/features/profile";
import { useTheme } from "@/providers/theme-provider";
import { haptics } from "@/lib/telegram/haptics";
import {
  getSelectedDabber,
  setSelectedDabber,
  DABBER_OPTIONS,
} from "@/lib/theme/dabber-theme";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";

const DEFAULT_SUPPORT_TERMS_SECTIONS = [
  {
    title: "1. Fair & Verified Draws",
    body: "All Friends Bingo draws run on our authoritative server. Winning patterns and BINGO claims are validated server-side against official called numbers.",
  },
  {
    title: "2. Winner Window & Split Prizes",
    body: "BINGO claims must arrive before the active winner window closes. Simultaneous verified winners in the same round share the prize pool evenly.",
  },
  {
    title: "3. Cartela Registration & Holds",
    body: "Reserved cartelas are held temporarily until confirmed. Once registered into a round, entries are final unless the session is cancelled by the house.",
  },
  {
    title: "4. Deposits & Payment Verification",
    body: "Deposits are accepted only through official configured Ethiopian channels (Telebirr, CBE, Awash, BOA). Duplicate, altered, or mismatched receipts are automatically rejected.",
  },
  {
    title: "5. Withdrawals & Locked Balance",
    body: "Withdrawal requests require your account password and temporarily move funds to Locked Balance until paid. Rejected or failed payouts return immediately to your available balance.",
  },
  {
    title: "6. Bonus Cartelas, Cashback & Big Game Tickets",
    body: "Welcome bonus cartelas apply to eligible Normal games. Registration cashback pays ETB directly to your cash wallet when session thresholds are met.",
  },
  {
    title: "7. Account Security & Fair Conduct",
    body: "Keep your password and 4-digit OTP codes private. Abusive automation, multiple-account bonus abuse, or fraud may result in account suspension subject to support review.",
  },
] as const;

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
  const { data: displayConfig } = useAppDisplayConfigQuery();

  // Initialize with SSR-safe defaults; hydrate from localStorage after mount.
  const [sortMode, setSortMode] = useState<SortMode>("smart");
  const [maxRemains, setMaxRemains] = useState<number>(4);
  const [dabberId, setDabberId] = useState<string>(DABBER_OPTIONS[0].id);
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    try {
      const savedSort = localStorage.getItem(SORT_STORAGE_KEY);
      if (savedSort === "smart" || savedSort === "lines" || savedSort === "manual") {
        setSortMode(savedSort);
      }
      const savedRemains = Number(localStorage.getItem(SORT_MAX_REMAINS_KEY));
      if (savedRemains >= 1 && savedRemains <= 4) {
        setMaxRemains(savedRemains);
      }
      setDabberId(getSelectedDabber().id);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    setAvatarId(user?.id ? getSavedAvatarId(user.id) : null);
  }, [user?.id]);

  const activeAvatar = avatarId ? AVATAR_PRESETS.find((a) => a.id === avatarId) ?? null : null;

  const handleSortModeChange = (mode: SortMode) => {
    haptics.selection();
    setSortMode(mode);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  };

  const handleMaxRemainsChange = (value: number) => {
    haptics.selection();
    setMaxRemains(value);
    try {
      localStorage.setItem(SORT_MAX_REMAINS_KEY, String(value));
    } catch {
      // ignore
    }
  };

  const handleLanguageChange = (newLocale: string) => {
    haptics.selection();
    try {
      localStorage.setItem("fb_locale_selected", newLocale);
    } catch {
      // ignore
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
          ? t("settingsAutoMarkLockedToast")
          : t("settingsAutoBingoLockedToast"),
      );
      return;
    }

    try {
      await updateFeatureMutation.mutateAsync({ [field]: !currentVal });
      toast.success(t("settingsAutomationUpdated"));
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : t("settingsUpdateFailed");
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
      toast.error(t("settingsLogoutFailed"));
    } finally {
      setIsLoggingOut(false);
      setIsLogoutConfirmOpen(false);
    }
  };

  const autoMarkGranted = featureSettings?.autoMarkGranted ?? user?.autoMarkGranted ?? false;
  const autoMarkEnabled = featureSettings?.autoMarkEnabled ?? user?.autoMarkEnabled ?? false;
  const autoBingoGranted = featureSettings?.autoBingoGranted ?? user?.autoBingoGranted ?? false;
  const autoBingoEnabled = featureSettings?.autoBingoEnabled ?? user?.autoBingoEnabled ?? false;
  const showBigGamePromo = displayConfig?.bigGamePromotionCardEnabled !== false;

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
            <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface-raised text-2xl font-black text-foreground">
              {!isAuthenticated ? (
                <UserIcon className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              ) : activeAvatar ? (
                activeAvatar.emoji
              ) : (
                <span className="text-base font-black text-purple-700 dark:text-amber-400">
                  {getUserInitials(user?.fullName)}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-black text-foreground">
                  {isUserLoading
                    ? "..."
                    : isAuthenticated
                      ? user?.fullName || t("defaultPlayerName")
                      : t("guestPlayer")}
                </h2>
                {isAuthenticated && (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-500">
                    {t("verifiedBadge")}
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {isAuthenticated
                  ? user?.phoneNumber ||
                    (user?.telegramUsername ? `@${user.telegramUsername}` : t("defaultPlayerName"))
                  : t("settingsSignInSubtitle")}
              </p>
              {isAuthenticated && wallet && (
                <p className="mt-0.5 text-[11px] font-bold text-primary dark:text-gold tabular-nums">
                  {formatMoney(wallet.balance) ?? `0.00 ${CURRENCY}`} •{" "}
                  {wallet.bonusCartelas || 0} {t("bonusCartelas")}
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Link>
      </div>

      {/* Big Game Quick-Access Card */}
      {showBigGamePromo ? (
        <Link
          href="/play/big-game"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between gap-3 rounded-3xl border border-amber-500/35 bg-gradient-to-r from-purple-700/15 via-card to-amber-500/15 p-4 shadow-sm transition hover:border-amber-500/60"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-500">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black text-foreground">
                {wallet?.bigGameName || t("bigGameTitle")}
              </p>
              <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                {isAuthenticated
                  ? t("settingsBigGameTickets", { count: wallet?.bigGameTicketBalance ?? 0 })
                  : t("settingsBigGameSubtitle")}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
        </Link>
      ) : null}

      {/* 2. Gameplay Automation */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            {t("settingsGameplaySection")}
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
                {autoMarkGranted ? t("settingsGranted") : t("settingsLocked")}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">{t("settingsAutoMarkDesc")}</p>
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
                {autoBingoGranted ? t("settingsGranted") : t("settingsLocked")}
              </span>
            </div>
            <p className="text-[10px] text-muted-foreground">{t("settingsAutoBingoDesc")}</p>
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

        {/* Cartela Sort Mode (3 modes + Smart maxRemains threshold) */}
        <div className="px-4 py-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
              <span className="text-xs font-extrabold text-foreground">
                {t("cartelaSortMode")}
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground">
              {t("settingsDuringLiveRounds")}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "smart", label: t("sortModeSmart") },
                { id: "lines", label: t("sortModeLines") },
                { id: "manual", label: t("sortModeManual") },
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

          {sortMode === "smart" ? (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-semibold text-muted-foreground">
                {t("settingsSmartMaxRemains")}
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleMaxRemainsChange(n)}
                    className={`h-7 w-7 rounded-lg border text-[11px] font-black tabular-nums transition ${
                      maxRemains === n
                        ? "border-amber-500 bg-amber-500/20 text-amber-600 dark:text-amber-300"
                        : "border-border bg-surface-raised text-muted-foreground"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* 3. Preferences Sub-Pages & Theme / Language / Dabber */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <Palette className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            {t("settingsAppearanceSection")}
          </h3>
        </div>

        <Link
          href="/settings/sound"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Volume2 className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("soundSettings")}</p>
              <p className="text-[10px] text-muted-foreground">{t("soundSettingsSubtitle")}</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        <Link
          href="/settings/notifications"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Bell className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <div>
              <p className="text-xs font-bold text-foreground">
                {t("notificationPreferences")}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {t("settingsNotificationsSubtitle")}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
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
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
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
            <Globe className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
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
          <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-gold" aria-hidden="true" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            {t("settingsAccountSection")}
          </h3>
        </div>

        <Link
          href="/history"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <History className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <span className="text-xs font-bold text-foreground">{t("gameHistory")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        <Link
          href="/leaderboard"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
            <span className="text-xs font-bold text-foreground">{t("leaderboard")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        <Link
          href="/cartelas"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-4 w-4 text-purple-700 dark:text-amber-400" aria-hidden="true" />
            <span className="text-xs font-bold text-foreground">{t("cartelas")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>

        {isAuthenticated && (
          <>
            <Link
              href="/profile/sessions"
              onClick={() => haptics.selection()}
              className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
                <span className="text-xs font-bold text-foreground">
                  {t("activeSessions")}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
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
                <Lock className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
                <span className="text-xs font-bold text-foreground">
                  {user?.hasPassword ? t("changePassword") : t("setPassword")}
                </span>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </button>
          </>
        )}

        <Link
          href="/support"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <HeadphonesIcon className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <span className="text-xs font-bold text-foreground">{t("contactSupport")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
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
            <FileText className="h-4 w-4 text-primary dark:text-gold" aria-hidden="true" />
            <span className="text-xs font-bold text-foreground">{t("termsConditions")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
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
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>{isLoggingOut ? t("loggingOut") : t("logOutSession")}</span>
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
          {t("signInOrCreateAccount")}
        </button>
      )}

      {/* Logout Confirmation */}
      {isLogoutConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 shadow-2xl space-y-4 text-center">
            <h3 className="text-base font-black text-foreground">{t("logoutConfirmTitle")}</h3>
            <p className="text-xs text-muted-foreground">{t("logoutConfirmMessage")}</p>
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
                {t("logout")}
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
                aria-label={t("close")}
                className="rounded-lg p-1 text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto pr-1 text-xs text-muted-foreground">
              {supportConfig?.termsBody ? (
                <p className="whitespace-pre-line">{supportConfig.termsBody}</p>
              ) : (
                DEFAULT_SUPPORT_TERMS_SECTIONS.map((section) => (
                  <div key={section.title} className="space-y-1">
                    <p className="font-bold text-foreground">{section.title}</p>
                    <p>{section.body}</p>
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsTermsOpen(false)}
              className="w-full rounded-2xl bg-amber-500 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-400"
            >
              {t("iUnderstand")}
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
