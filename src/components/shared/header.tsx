"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Bell, Headphones, KeyRound, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth } from "@/features/auth/auth-context";
import { useTranslations } from "next-intl";
import { inboxBadge } from "@/features/notifications/notifications.cache";
import { useBroadcastsQuery } from "@/features/notifications/notifications.queries";
import { useSupportUnreadCountQuery } from "@/features/support/support.queries";
import { cn } from "@/lib/utils";
import { useSocket } from "@/lib/socket/socket-provider";
import { SoundToggle } from "./sound-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

const formatBadge = (count: number) => (count > 99 ? "99+" : String(count));

export function Header() {
  const t = useTranslations("messagesFlow");
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { user: tgUser } = useTma();
  const { user, isAuthenticated, isLoading, openAuthModal } = useAuth();
  const { data: broadcasts } = useBroadcastsQuery();
  const { data: supportUnread = 0 } = useSupportUnreadCountQuery();
  const { isConnected } = useSocket();

  const handleSoftRefresh = async () => {
    if (refreshing) return;
    haptics.selection();
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries({ refetchType: "active" });
    } finally {
      setTimeout(() => setRefreshing(false), 450);
    }
  };

  const badge = inboxBadge(broadcasts);
  // Like mobile: no bell for guests or while a forced notice blocks the app.
  const showBell = isAuthenticated && !broadcasts?.forcedBroadcast;

  const displayName = isAuthenticated
    ? user?.fullName?.split(" ")[0] || tgUser?.first_name || "Player"
    : null;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-border bg-card/95 px-3.5 backdrop-blur-md transition-colors">
      <Link href="/play" onClick={() => haptics.selection()} className="flex min-w-0 items-center gap-2">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-raised shadow-sm">
          <Image
            src="/app-logo.png"
            alt="Friends Bingo"
            width={36}
            height={36}
            className="h-full w-full object-contain p-0.5"
            priority
          />
          <span
            className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ring-card ${
              isConnected ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
            }`}
            title={isConnected ? t("headerRealtimeConnected") : t("headerRealtimeReconnecting")}
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-black tracking-tight text-foreground leading-none">
            FRIENDS BINGO
          </span>
          <span className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
            {displayName ? t("headerGreeting", { name: displayName }) : t("headerTagline")}
          </span>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        {!isLoading && !isAuthenticated && (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("guest_prompt");
            }}
            className="flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-700 to-indigo-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition active:scale-95 dark:from-amber-500 dark:to-amber-600 dark:text-slate-950"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{t("headerSignIn")}</span>
          </button>
        )}

        {showBell ? (
          <Link
            href="/notifications"
            onClick={() => haptics.selection()}
            className="relative flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground transition-colors hover:border-amber-500/40"
            aria-label={
              badge.count > 0 ? `${t("headerAnnouncements")} (${badge.count})` : t("headerAnnouncements")
            }
          >
            <Bell className={cn("h-3.5 w-3.5", badge.urgent && "animate-pulse")} />
            {badge.count > 0 && (
              <span
                className={cn(
                  "absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-black tabular-nums",
                  badge.urgent ? "bg-rose-600 text-white" : "bg-amber-400 text-purple-900",
                )}
              >
                {formatBadge(badge.count)}
              </span>
            )}
          </Link>
        ) : null}

        <Link
          href="/support"
          onClick={() => haptics.selection()}
          className="relative flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground hover:border-amber-500/40 transition-colors"
          aria-label={supportUnread > 0 ? `${t("headerSupport")} (${supportUnread})` : t("headerSupport")}
        >
          <Headphones className="h-3.5 w-3.5" />
          {supportUnread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-black text-slate-950 tabular-nums">
              {formatBadge(supportUnread)}
            </span>
          )}
        </Link>

        <button
          type="button"
          onClick={() => void handleSoftRefresh()}
          aria-label={t("headerRefresh")}
          title={t("headerRefresh")}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground transition-colors hover:border-amber-500/40 active:scale-90"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden="true" />
        </button>

        <LanguageSwitcher />
        <SoundToggle />
      </div>
    </header>
  );
}
