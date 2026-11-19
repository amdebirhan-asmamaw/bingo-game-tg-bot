"use client";

import React from "react";
import { LayoutGrid, Play, Settings, Trophy, Wallet } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations();

  const navItems = [
    {
      href: "/cartelas",
      label: t("cartelas"),
      Icon: LayoutGrid,
      matchPrefixes: ["/cartelas"],
    },
    {
      href: "/play",
      label: t("play"),
      Icon: Play,
      highlight: true,
      matchPrefixes: ["/", "/play"],
    },
    {
      href: "/wallet",
      label: t("wallet"),
      Icon: Wallet,
      matchPrefixes: ["/wallet"],
    },
    {
      href: "/leaderboard",
      label: t("leaderboard"),
      Icon: Trophy,
      matchPrefixes: ["/leaderboard", "/history"],
    },
    {
      href: "/settings",
      label: t("settings"),
      Icon: Settings,
      matchPrefixes: ["/settings", "/more", "/profile", "/notifications", "/support"],
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 pb-safe backdrop-blur-lg transition-colors">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-1">
        {navItems.map(({ href, label, Icon, highlight, matchPrefixes }) => {
          const isActive = matchPrefixes.some((prefix) =>
            prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`),
          );

          return (
            <Link
              key={href}
              href={href}
              onClick={() => haptics.selection()}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-center transition-all ${
                highlight ? "relative -top-2.5" : ""
              }`}
            >
              {highlight ? (
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95 ${
                    isActive
                      ? "bg-gradient-to-tr from-purple-800 via-indigo-600 to-amber-500 text-white shadow-purple-900/40 ring-4 ring-amber-400/40"
                      : "border border-border bg-surface-raised text-foreground shadow-sm"
                  }`}
                >
                  <Icon className="h-5 w-5 fill-current" />
                </div>
              ) : (
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-xl transition-colors ${
                    isActive
                      ? "text-purple-900 dark:text-amber-400"
                      : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              )}

              <span
                className={`max-w-[64px] truncate text-[9px] tracking-tight ${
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
