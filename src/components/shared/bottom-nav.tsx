"use client";

import React from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { haptics } from "@/lib/telegram/haptics";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations();

  const navItems = [
    { href: "/", label: t("lobby"), icon: "🏠" },
    { href: "/play", label: t("play"), icon: "🎮", highlight: true },
    { href: "/cartelas", label: t("cartelas"), icon: "🎟️" },
    { href: "/wallet", label: t("wallet"), icon: "💼" },
    { href: "/profile", label: t("profile"), icon: "⚙️" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800/80 bg-slate-950/90 pb-safe backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
        {navItems.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => haptics.selection()}
              className={`relative flex flex-col items-center justify-center gap-1 px-3 py-1 text-center transition-all ${
                item.highlight
                  ? "relative -top-2"
                  : ""
              }`}
            >
              {item.highlight ? (
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl shadow-lg transition-transform active:scale-95 ${
                    isActive
                      ? "bg-gradient-to-tr from-blue-600 to-indigo-500 text-2xl shadow-blue-500/40 ring-4 ring-blue-500/20"
                      : "bg-slate-800 text-2xl border border-slate-700/80 shadow-slate-900/50"
                  }`}
                >
                  {item.icon}
                </div>
              ) : (
                <div className="text-xl">{item.icon}</div>
              )}

              <span
                className={`text-[10px] font-bold ${
                  isActive ? "text-blue-400" : "text-slate-400"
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
