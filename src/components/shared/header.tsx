"use client";

import React from "react";
import Image from "next/image";
import { Bell, Headphones, KeyRound, Wallet } from "lucide-react";
import { useTma } from "@/lib/telegram/tma-provider";
import { useAuth } from "@/features/auth";
import { useWalletQuery } from "@/features/wallet/wallet.queries";
import { useBroadcastsQuery } from "@/features/notifications";
import { useSupportUnreadCountQuery } from "@/features/support";
import { useSocket } from "@/lib/socket/socket-provider";
import { SoundToggle } from "./sound-toggle";
import { LanguageSwitcher } from "./language-switcher";
import { Link } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

export function Header() {
  const { user: tgUser } = useTma();
  const { user, isAuthenticated, isLoading, openAuthModal } = useAuth();
  const { data: wallet } = useWalletQuery();
  const { data: broadcasts } = useBroadcastsQuery();
  const { data: supportUnread = 0 } = useSupportUnreadCountQuery();
  const { isConnected } = useSocket();

  const unreadNotifications = broadcasts?.unreadCount ?? 0;

  const displayName = isAuthenticated
    ? user?.fullName?.split(" ")[0] || tgUser?.first_name || "Player"
    : null;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-border bg-card/95 px-3.5 backdrop-blur-md transition-colors">
      <Link href="/play" onClick={() => haptics.selection()} className="flex min-w-0 items-center gap-2">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-raised shadow-sm">
          <Image
            src="/app-logo.png"
            alt="Friends Bingo Logo"
            width={36}
            height={36}
            className="h-full w-full object-contain p-0.5"
            priority
          />
          <span
            className={`absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ring-card ${
              isConnected ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
            }`}
            title={isConnected ? "Realtime Connected" : "Reconnecting..."}
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-black tracking-tight text-foreground leading-none">
            FRIENDS BINGO
          </span>
          <span className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
            {displayName ? `Hi, ${displayName}` : "Play & Win Real ETB"}
          </span>
        </div>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5">
        {isLoading ? (
          <div className="flex h-7 w-16 items-center justify-center rounded-full border border-border bg-surface-raised px-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          </div>
        ) : isAuthenticated ? (
          <Link
            href="/wallet"
            onClick={() => haptics.selection()}
            className="flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs font-extrabold text-foreground shadow-sm transition hover:border-amber-500/50 tabular-nums"
          >
            <Wallet className="h-3.5 w-3.5 text-amber-500" />
            <span>{Number(wallet?.balance ?? 0).toLocaleString()}</span>
            <span className="text-[9px] font-bold text-muted-foreground">ETB</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              openAuthModal("guest_prompt");
            }}
            className="flex items-center gap-1 rounded-full bg-gradient-to-r from-purple-700 to-indigo-600 px-2.5 py-1 text-xs font-bold text-white shadow-sm transition active:scale-95 dark:from-amber-500 dark:to-amber-600 dark:text-slate-950"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
        )}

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
