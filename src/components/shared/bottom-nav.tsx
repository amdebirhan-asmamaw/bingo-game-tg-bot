"use client";

import React from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations();

  const navItems = [
    { href: "/cartelas", label: t("cartelas"), icon: "🎟️" },
    { href: "/play", label: t("play"), icon: "🎮", highlight: true },
    { href: "/wallet", label: t("wallet"), icon: "💼" },
    { href: "/leaderboard", label: t("leaderboard"), icon: "🏆" },
    { href: "/more", label: t("settings"), icon: "⚙️" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-card/95 pb-safe backdrop-blur-lg transition-colors">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-1">
        {navItems.map((item) => {
          const isActive =
            item.href === "/play"
              ? pathname === "/" || pathname === "/play" || pathname.startsWith("/play/")
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => haptics.selection()}
              className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-center transition-all ${
                item.highlight ? "relative -top-2.5" : ""
              }`}
            >
              {item.highlight ? (
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95 ${
                    isActive
                      ? "bg-gradient-to-tr from-purple-700 via-indigo-600 to-amber-500 text-2xl shadow-purple-900/40 ring-4 ring-amber-400/40"
                      : "bg-surface-raised text-2xl border border-border shadow-sm"
                  }`}
                >
                  {item.icon}
                </div>
              ) : (
                <div className="text-lg">{item.icon}</div>
              )}

              <span
                className={`text-[9px] font-bold tracking-tight truncate max-w-[64px] ${
                  isActive
                    ? "text-purple-900 dark:text-amber-400 font-black"
                    : "text-muted-foreground font-semibold"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
