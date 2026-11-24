"use client";

import React from "react";
import { Play, Settings, Trophy, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBigGameCurrentQuery } from "@/features/games";
import { Link, usePathname } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

export type BottomTabId = "play" | "bigGame" | "wallet" | "settings";

const SETTINGS_PREFIXES = [
  "/settings",
  "/profile",
  "/more",
  "/history",
  "/leaderboard",
  "/cartelas",
  "/notifications",
  "/support",
];

/** Pure route matcher so `/play/big-game` activates Big Game without activating Play. */
export function resolveActiveBottomTab(pathname: string): BottomTabId {
  if (pathname === "/play/big-game" || pathname.startsWith("/play/big-game/")) {
    return "bigGame";
  }
  if (pathname === "/wallet" || pathname.startsWith("/wallet/")) {
    return "wallet";
  }
  if (
    SETTINGS_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return "settings";
  }
  return "play";
}

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations();
  const { data: bigGame } = useBigGameCurrentQuery();

  const activeTab = resolveActiveBottomTab(pathname);
  const bigGameStatus = bigGame?.session?.status;
  const isBigGameHot =
    bigGameStatus === "PLAYING" ||
    bigGameStatus === "CHECKING" ||
    bigGameStatus === "WINNER_WINDOW" ||
    (bigGameStatus === "READY" && bigGame?.session?.registrationOpen !== false);

  const navItems: Array<{
    id: BottomTabId;
    href: string;
    label: string;
    Icon: typeof Play;
    badgeDot?: boolean;
  }> = [
    {
      id: "play",
      href: "/play",
      label: t("play"),
      Icon: Play,
    },
    {
      id: "bigGame",
      href: "/play/big-game",
      label: t("bigGame"),
      Icon: Trophy,
      badgeDot: isBigGameHot,
    },
    {
      id: "wallet",
      href: "/wallet",
      label: t("wallet"),
      Icon: Wallet,
    },
    {
      id: "settings",
      href: "/settings",
      label: t("settings"),
      Icon: Settings,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 pb-safe backdrop-blur-lg transition-colors">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {navItems.map(({ id, href, label, Icon, badgeDot }) => {
          const isActive = activeTab === id;

          return (
            <Link
              key={id}
              href={href}
              onClick={() => haptics.selection()}
              className="relative flex flex-1 flex-col items-center justify-center gap-1 py-1 text-center transition-all active:scale-95"
            >
              <div
                className={`relative flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-200 ${
                  isActive
                    ? "bg-purple-900/15 text-purple-900 dark:bg-amber-400/20 dark:text-amber-400 font-bold shadow-sm ring-1 ring-purple-900/20 dark:ring-amber-400/30"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
                {badgeDot && (
                  <span
                    className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card animate-pulse"
                    aria-hidden
                  />
                )}
              </div>

              <span
                className={`max-w-[76px] truncate text-[10px] tracking-tight ${
                  isActive
                    ? "font-black text-purple-900 dark:text-amber-400"
                    : "font-semibold text-muted-foreground"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
