"use client";

import React, { useState, useRef, useEffect } from "react";
import { useLocale } from "next-intl";
import { useRouter, usePathname } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

const LOCALES = [
  { code: "en", label: "EN", flag: "🇬🇧", name: "English" },
  { code: "am", label: "አማ", flag: "🇪🇹", name: "አማርኛ" },
  { code: "om", label: "OM", flag: "🇪🇹", name: "Afaan Oromoo" },
  { code: "ti", label: "ትግ", flag: "🇪🇹", name: "ትግርኛ" },
] as const;

export function LanguageSwitcher() {
  const currentLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const active = LOCALES.find((l) => l.code === currentLocale) || LOCALES[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const switchLocale = (localeCode: "en" | "am" | "om" | "ti") => {
    haptics.selection();
    setOpen(false);
    if (localeCode !== currentLocale) {
      router.replace(pathname, { locale: localeCode });
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          haptics.selection();
          setOpen((prev) => !prev);
        }}
        className="flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-xs font-bold text-slate-200 shadow-sm transition hover:border-slate-600 hover:text-white"
        aria-label="Change language"
      >
        <span>{active.flag}</span>
        <span>{active.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-36 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/95 py-1 shadow-xl backdrop-blur-md z-50 animate-in fade-in zoom-in-95 duration-100">
          {LOCALES.map((loc) => {
            const isSelected = currentLocale === loc.code;
            return (
              <button
                key={loc.code}
                type="button"
                onClick={() => switchLocale(loc.code)}
                className={`flex w-full items-center justify-between px-3 py-1.5 text-xs font-medium transition ${
                  isSelected
                    ? "bg-blue-600/20 text-blue-400 font-bold"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span>{loc.flag}</span>
                  <span>{loc.name}</span>
                </div>
                {isSelected && <span className="text-blue-400 text-xs">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
