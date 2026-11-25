"use client";

import React, { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  ChevronRight,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
  Trophy,
  User as UserIcon,
  Wallet,
} from "lucide-react";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth } from "@/features/auth/auth-context";
import { SecurityPasswordModal } from "@/features/auth/components/security-password-modal";
import { useWalletQuery } from "@/features/wallet";
import {
  AVATAR_PRESETS,
  EditProfileModal,
  getSavedAvatarId,
  getUserInitials,
  TelegramLinkCard,
} from "@/features/profile";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY, formatMoney } from "@/lib/utils/money.util";

export default function ProfilePage() {
  const t = useTranslations();
  const { user: tgUser } = useTma();
  const {
    user,
    isLoading: isUserLoading,
    isAuthenticated,
    openAuthModal,
    refetchUser,
    logout,
  } = useAuth();
  const { data: wallet, refetch: refetchWallet, isFetching: isWalletFetching } = useWalletQuery();

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [avatarId, setAvatarId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Read saved avatar after mount to prevent SSR/client hydration mismatch
  useEffect(() => {
    setAvatarId(user?.id ? getSavedAvatarId(user.id) : null);
  }, [user?.id]);

  const activeAvatarPreset = avatarId
    ? AVATAR_PRESETS.find((p) => p.id === avatarId)
    : null;

  const balance = Number(wallet?.balance ?? 0);
  const lockedBalance = Number(wallet?.lockedBalance ?? 0);
  const initials = getUserInitials(user?.fullName || tgUser?.first_name);

  const handleRefresh = async () => {
    haptics.selection();
    setIsRefreshing(true);
    try {
      await Promise.all([refetchUser(), refetchWallet()]);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header / Identity Card */}
      {isUserLoading ? (
        <div className="flex animate-pulse items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm">
          <div className="h-16 w-16 rounded-2xl bg-surface-raised" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-32 rounded bg-surface-raised" />
            <div className="h-3 w-24 rounded bg-surface-raised" />
          </div>
        </div>
      ) : !isAuthenticated ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-6 text-center shadow-sm">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-800 to-indigo-600 text-3xl text-white shadow-lg">
            <UserIcon className="h-8 w-8" />
          </div>
          <div>
            <h2 className="text-base font-black text-foreground">{t("guestPlayer")}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t("profileGuestSubtitle")}
            </p>
          </div>
          <div className="flex w-full items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("login");
              }}
              className="flex-1 rounded-2xl bg-purple-700 py-3 text-xs font-black text-white shadow-md transition active:scale-95 dark:bg-amber-500 dark:text-slate-950"
            >
              {t("signIn")}
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                openAuthModal("register");
              }}
              className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-foreground transition active:scale-95"
            >
              {t("createAccount")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-sm">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setIsEditProfileOpen(true);
            }}
            className="group relative transition-transform active:scale-95"
            title={t("editAvatar")}
          >
            {activeAvatarPreset ? (
              <div
                className={`flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr ${activeAvatarPreset.bgGradient} text-3xl shadow-lg ring-2 ring-white/20`}
              >
                {activeAvatarPreset.emoji}
              </div>
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-800 via-indigo-600 to-amber-500 text-xl font-black text-white shadow-lg ring-2 ring-white/20">
                {initials}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface-raised text-[10px] shadow">
              ✏️
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-base font-black text-foreground">
                {user?.fullName || tgUser?.first_name || "Bingo Player"}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={isRefreshing || isWalletFetching}
                  className="rounded-lg border border-border bg-surface-raised p-1.5 text-muted-foreground hover:text-foreground disabled:opacity-50"
                  aria-label={t("refresh")}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing || isWalletFetching ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection();
                    setIsEditProfileOpen(true);
                  }}
                  className="text-[11px] font-bold text-purple-700 hover:opacity-80 dark:text-amber-400"
                >
                  {t("editAvatar")}
                </button>
              </div>
            </div>
            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {user?.phoneNumber || (tgUser?.username ? `@${tgUser.username}` : "Telegram Player")}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-purple-700/20 bg-purple-700/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-amber-400">
                {user?.role === "ADMIN" ? "Admin" : "Player"}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  user?.status === "ACTIVE"
                    ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-rose-500/20 bg-rose-500/10 text-rose-500"
                }`}
              >
                {user?.status === "ACTIVE" ? t("verifiedActive") : user?.status}
              </span>
              {user?.createdAt && (
                <span className="rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  {new Date(user.createdAt).toLocaleDateString(undefined, { month: "short", year: "numeric" })}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wallet Snapshot */}
      {isAuthenticated && (
        <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-amber-500" />
              <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                {t("walletSnapshot")}
              </h3>
            </div>
            <Link
              href="/wallet"
              onClick={() => haptics.selection()}
              className="text-[11px] font-bold text-purple-700 dark:text-amber-400"
            >
              {t("openWallet")} →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-border bg-surface-raised p-3">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                {t("available")}
              </span>
              <p className="mt-1 text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatMoney(balance)} {CURRENCY}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface-raised p-3">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                {t("locked")}
              </span>
              <p className="mt-1 text-sm font-black text-foreground tabular-nums">
                {formatMoney(lockedBalance)} {CURRENCY}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-surface-raised p-3">
              <span className="text-[10px] font-semibold uppercase text-muted-foreground">
                {t("bonusCartelas")}
              </span>
              <p className="mt-1 text-sm font-black text-amber-500 tabular-nums">
                {wallet?.bonusCartelas ?? 0}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Security & Sessions */}
      {isAuthenticated && (
        <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary dark:text-gold" />
            <h3 className="text-xs font-black uppercase tracking-wider text-muted-foreground">
              {t("security")}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setIsPasswordModalOpen(true);
            }}
            className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-raised p-3.5 text-left hover:border-amber-500/40"
          >
            <div className="flex items-center gap-3">
              <Lock className="h-4 w-4 text-primary dark:text-gold" />
              <div>
                <p className="text-xs font-bold text-foreground">
                  {user?.hasPassword ? t("changePassword") : t("setAccountPassword")}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {t("passwordSecurityHint")}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>

          <Link
            href="/profile/sessions"
            onClick={() => haptics.selection()}
            className="flex w-full items-center justify-between rounded-2xl border border-border bg-surface-raised p-3.5 hover:border-amber-500/40"
          >
            <div className="flex items-center gap-3">
              <Smartphone className="h-4 w-4 text-primary dark:text-gold" />
              <div>
                <p className="text-xs font-bold text-foreground">{t("activeSessions")}</p>
                <p className="text-[10px] text-muted-foreground">
                  {t("activeSessionsHint")}
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>

          <TelegramLinkCard />
        </div>
      )}

      {/* Activity & Preferences */}
      <div className="rounded-3xl border border-border bg-card overflow-hidden shadow-sm divide-y divide-border">
        <Link
          href="/history"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <History className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("gameHistory")}</p>
              <p className="text-[10px] text-muted-foreground">
                {t("gameHistoryHint")}
              </p>
            </div>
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
            <div>
              <p className="text-xs font-bold text-foreground">{t("leaderboard")}</p>
              <p className="text-[10px] text-muted-foreground">
                {t("leaderboardHint")}
              </p>
            </div>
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
            <div>
              <p className="text-xs font-bold text-foreground">{t("cartelas")}</p>
              <p className="text-[10px] text-muted-foreground">
                {t("cartelasHubHint")}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/settings"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3.5 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <Settings className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("settings")}</p>
              <p className="text-[10px] text-muted-foreground">
                {t("settingsHubHint")}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>
      </div>

      {isAuthenticated && (
        <button
          type="button"
          onClick={() => {
            haptics.notification("warning");
            void logout();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3 text-xs font-black text-rose-500 transition hover:bg-rose-500/15 active:scale-95"
        >
          <LogOut className="h-4 w-4" />
          <span>{t("logout")}</span>
        </button>
      )}

      {user && (
        <>
          <EditProfileModal
            isOpen={isEditProfileOpen}
            onClose={() => setIsEditProfileOpen(false)}
            userId={user.id}
            currentFullName={user.fullName}
            currentAvatarId={avatarId}
            onAvatarChanged={(nextId) => setAvatarId(nextId)}
          />
          <SecurityPasswordModal
            isOpen={isPasswordModalOpen}
            onClose={() => setIsPasswordModalOpen(false)}
            hasPassword={user.hasPassword ?? true}
          />
        </>
      )}
    </div>
  );
}
