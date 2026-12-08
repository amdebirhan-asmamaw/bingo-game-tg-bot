"use client";

import React from "react";
import Image from "next/image";
import { Bell, Headphones, KeyRound, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/features/auth/use-auth";
import { useBroadcastsQuery } from "@/features/notifications";
import { useSupportUnreadCountQuery } from "@/features/support";
import {
  useConnectionStatus,
  type ConnectionStatus,
} from "@/lib/socket/socket-provider";
import { SoundToggle } from "./sound-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";
import { CURRENCY } from "@/lib/utils/money.util";
import { cn } from "@/lib/utils";

const CONNECTION_BADGE_STYLE: Record<
  ConnectionStatus,
  { pill: string; dot: string; labelKey: "connectionOnline" | "connectionReconnecting" | "connectionOffline" }
> = {
  online: {
    pill: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    labelKey: "connectionOnline",
  },
  reconnecting: {
    pill: "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300",
    dot: "bg-amber-500 animate-pulse",
    labelKey: "connectionReconnecting",
  },
  offline: {
    pill: "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500",
    labelKey: "connectionOffline",
  },
};

export function ConnectionStatusBadge({ status }: { status: ConnectionStatus }) {
  const t = useTranslations();
  const cfg = CONNECTION_BADGE_STYLE[status];
  const Icon = status === "offline" ? WifiOff : Wifi;
  const label = t(cfg.labelKey);

  return (
    <span
      data-testid="header-connection-status"
      role="status"
      aria-live="polite"
      title={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-black leading-none transition-colors",
        cfg.pill,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", cfg.dot)} aria-hidden />
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="sr-only min-[28rem]:not-sr-only">{label}</span>
    </span>
  );
}

export function Header() {
  const t = useTranslations();
  const { user, isAuthenticated, isLoading, openAuthModal } = useAuth();
  const { data: broadcasts } = useBroadcastsQuery();
  const { data: supportUnread = 0 } = useSupportUnreadCountQuery();
  const connectionStatus = useConnectionStatus();

  const unreadNotifications = broadcasts?.unreadCount ?? 0;

  // Only the signed-in account's own name; guests see no Telegram identity.
  const displayName = isAuthenticated ? user?.fullName?.split(" ")[0] || "Player" : null;

  return (
    <header className="sticky top-0 z-40 flex h-12 items-center justify-between gap-2 border-b border-border bg-card px-2.5">
      <Link href="/play" onClick={() => haptics.selection()} className="flex min-w-0 items-center gap-2">
        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-raised shadow-sm">
          <Image
            src="/app-logo.png"
            alt="Friends Bingo Logo"
            width={32}
            height={32}
            className="h-full w-full object-contain p-0.5"
            priority
          />
          <span
            className={cn(
              "absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ring-card",
              CONNECTION_BADGE_STYLE[connectionStatus].dot,
            )}
            aria-hidden
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-black tracking-tight text-foreground leading-none">
            FRIENDS BINGO
          </span>
          <span className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
            {displayName
              ? t("greetingPlayer", { name: displayName })
              : t("playAndWin", { currency: CURRENCY })}
          </span>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        <ConnectionStatusBadge status={connectionStatus} />

        {!isLoading && !isAuthenticated ? (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("login");
            }}
            className="flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-700 to-indigo-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition active:scale-95 dark:from-amber-500 dark:to-amber-600 dark:text-slate-950"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{t("signIn")}</span>
          </button>
        ) : null}

        <Link
          href="/notifications"
          onClick={() => haptics.selection()}
          className="relative flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground hover:border-amber-500/40 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="h-3.5 w-3.5" />
          {unreadNotifications > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black text-white tabular-nums">
              {unreadNotifications > 9 ? "9+" : unreadNotifications}
            </span>
          )}
        </Link>

        <Link
          href="/support"
          onClick={() => haptics.selection()}
          className="relative flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-foreground hover:border-amber-500/40 transition-colors"
          aria-label="Support"
        >
          <Headphones className="h-3.5 w-3.5" />
          {supportUnread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-black text-slate-950 tabular-nums">
              {supportUnread > 9 ? "9+" : supportUnread}
            </span>
          )}
        </Link>

        <LanguageSwitcher />
        <SoundToggle />
      </div>
    </header>
  );
}
