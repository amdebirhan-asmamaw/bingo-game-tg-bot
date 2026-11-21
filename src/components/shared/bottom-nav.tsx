"use client";

import React from "react";
import { Play, Settings, User, Wallet } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations();

  const navItems = [
    {
      href: "/play",
      label: t("play"),
      Icon: Play,
      matchPrefixes: ["/", "/play"],
    },
    {
      href: "/wallet",
      label: t("wallet"),
      Icon: Wallet,
      matchPrefixes: ["/wallet"],
    },
    {
      href: "/profile",
      label: t("profile"),
      Icon: User,
      matchPrefixes: ["/profile"],
    },
    {
      href: "/settings",
      label: t("settings"),
      Icon: Settings,
      matchPrefixes: ["/settings", "/more", "/notifications", "/support"],
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 pb-safe backdrop-blur-lg transition-colors">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {navItems.map(({ href, label, Icon, matchPrefixes }) => {
          const isActive = matchPrefixes.some((prefix) =>
            prefix === "/" ? pathname === "/" : pathname === prefix || pathname.startsWith(`${prefix}/`),
          );

          return (
            <Link
              key={href}
              href={href}
              onClick={() => haptics.selection()}
              className="relative flex flex-1 flex-col items-center justify-center gap-1 py-1 text-center transition-all active:scale-95"
            >
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-xl transition-all duration-200 ${
                  isActive
                    ? "bg-purple-900/15 text-purple-900 dark:bg-amber-400/20 dark:text-amber-400 font-bold shadow-sm ring-1 ring-purple-900/20 dark:ring-amber-400/30"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
              </div>

              <span
                className={`max-w-[72px] truncate text-[10px] tracking-tight ${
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
