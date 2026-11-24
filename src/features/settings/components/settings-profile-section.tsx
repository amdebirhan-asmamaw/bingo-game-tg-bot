"use client";

import React, { useState } from "react";
import { Pencil, Ticket, User as UserIcon, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/auth-context";
import {
  AVATAR_PRESETS,
  EditProfileModal,
  getSavedAvatarId,
  TelegramLinkCard,
} from "@/features/profile";
import { useWalletQuery } from "@/features/wallet";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { useTma } from "@/lib/telegram/tma-provider";
import { CURRENCY } from "@/lib/utils/money.util";

export function SettingsProfileSection() {
  const t = useTranslations();
  const { user: tgUser } = useTma();
  const { user, isLoading: isUserLoading, isAuthenticated, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [avatarOverride, setAvatarOverride] = useState<string | null | undefined>(undefined);

  const resolvedAvatarId =
    avatarOverride !== undefined
      ? avatarOverride
      : user?.id
        ? getSavedAvatarId(user.id)
        : null;

  const activeAvatarPreset = resolvedAvatarId
    ? AVATAR_PRESETS.find((p) => p.id === resolvedAvatarId)
    : null;

  const balance = Number(wallet?.balance ?? 0);
  const lockedBalance = Number(wallet?.lockedBalance ?? 0);
  const bonusCartelas = wallet?.bonusCartelas ?? 0;
  const bigGameTickets = wallet?.bigGameTicketBalance ?? 0;

  if (isUserLoading) {
    return (
      <div className="flex animate-pulse items-center gap-4 rounded-3xl border border-border bg-card p-4 shadow-sm">
        <div className="h-14 w-14 rounded-2xl bg-surface-raised" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 rounded bg-surface-raised" />
          <div className="h-3 w-24 rounded bg-surface-raised" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-5 text-center shadow-sm">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#2E1065] via-[#4C1D95] to-indigo-600 text-white shadow-md">
          <UserIcon className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-base font-black text-foreground">Guest Player</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Sign in to sync your wallet, customize your avatar, and manage security & gameplay preferences.
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("login");
            }}
            className="rounded-2xl bg-[#4C1D95] py-2.5 text-xs font-black text-white shadow-sm transition active:scale-95 dark:bg-[#F5C542] dark:text-[#0D0A14]"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("register");
            }}
            className="rounded-2xl border border-border bg-surface-raised py-2.5 text-xs font-bold text-foreground transition active:scale-95"
          >
            Create Account
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Unified Identity & Avatar Card */}
      <div className="rounded-3xl border border-border bg-card p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setIsEditProfileOpen(true);
            }}
            className="relative shrink-0 transition-transform active:scale-95"
            aria-label="Edit Avatar"
          >
            {activeAvatarPreset ? (
              <div
                className={`flex h-15 w-15 items-center justify-center rounded-2xl bg-gradient-to-tr ${activeAvatarPreset.bgGradient} text-3xl shadow-md ring-2 ring-white/20`}
              >
                {activeAvatarPreset.emoji}
              </div>
            ) : (
              <div className="flex h-15 w-15 items-center justify-center rounded-2xl bg-gradient-to-tr from-[#2E1065] via-[#4C1D95] to-amber-500 text-xl font-black text-white shadow-md ring-2 ring-white/20">
                {user?.fullName?.[0] || tgUser?.first_name?.[0] || "P"}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground shadow">
              <Pencil className="h-2.5 w-2.5" />
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate text-base font-black text-foreground">
                {user?.fullName || tgUser?.first_name || "Bingo Player"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  haptics.selection();
                  setIsEditProfileOpen(true);
                }}
                className="shrink-0 rounded-lg border border-border bg-surface-raised px-2 py-1 text-[10px] font-bold text-foreground active:scale-95"
              >
                Edit Avatar
              </button>
            </div>

            <p className="truncate text-xs text-muted-foreground tabular-nums">
              {user?.phoneNumber ||
                user?.phone ||
                (user?.telegramUsername
                  ? `@${user.telegramUsername}`
                  : tgUser?.username
                    ? `@${tgUser.username}`
                    : "Telegram Player")}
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
                {user?.status === "ACTIVE" ? "Verified" : user?.status || "Active"}
              </span>
              {user?.createdAt && (
                <span className="rounded-full border border-border bg-surface-raised px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  Joined{" "}
                  {new Date(user.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Compact Wallet Snapshot Strip */}
        <div className="border-t border-border/70 pt-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-muted-foreground">
              <Wallet className="h-3.5 w-3.5 text-amber-500" />
              {t("walletSnapshot")}
            </span>
            <Link
              href="/wallet"
              onClick={() => haptics.selection()}
              className="text-[11px] font-bold text-purple-700 dark:text-[#F5C542]"
            >
              {t("wallet")} →
            </Link>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="rounded-xl border border-border bg-surface-raised px-1.5 py-2">
              <p className="truncate text-[9px] font-bold uppercase text-muted-foreground">
                {t("available")}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                {balance.toLocaleString()} {CURRENCY}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-raised px-1.5 py-2">
              <p className="truncate text-[9px] font-bold uppercase text-muted-foreground">
                {t("locked")}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-black tabular-nums text-foreground">
                {lockedBalance.toLocaleString()} {CURRENCY}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-raised px-1.5 py-2">
              <p className="truncate text-[9px] font-bold uppercase text-muted-foreground">
                Bonus
              </p>
              <p className="mt-0.5 truncate text-[11px] font-black tabular-nums text-amber-600 dark:text-[#F5C542]">
                {bonusCartelas}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-raised px-1.5 py-2">
              <p className="flex items-center justify-center gap-0.5 truncate text-[9px] font-bold uppercase text-muted-foreground">
                <Ticket className="h-2.5 w-2.5" />
                {t("tickets")}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-black tabular-nums text-purple-700 dark:text-purple-300">
                {bigGameTickets}
              </p>
            </div>
          </div>
        </div>

        {/* Linked Telegram Account */}
        <TelegramLinkCard />
      </div>

      {user && (
        <EditProfileModal
          isOpen={isEditProfileOpen}
          onClose={() => setIsEditProfileOpen(false)}
          userId={user.id}
          currentFullName={user.fullName}
          currentAvatarId={resolvedAvatarId}
          onAvatarChanged={(nextId) => setAvatarOverride(nextId)}
        />
      )}
    </div>
  );
}
