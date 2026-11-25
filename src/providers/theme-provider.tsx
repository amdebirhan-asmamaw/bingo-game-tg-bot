"use client";

import React, { createContext, useCallback, useContext, useEffect, useState, useMemo } from "react";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

const THEME_STORAGE_KEY = "fb_theme_mode";

/** Telegram chrome colors matching `--background` in globals.css. */
const TELEGRAM_CHROME: Record<ResolvedTheme, string> = { dark: "#0D0A14", light: "#E8E2D8" };

function detectSystemTheme(): ResolvedTheme {
  const webApp = getTelegramWebApp();
  if (webApp?.colorScheme === "light" || webApp?.colorScheme === "dark") {
    return webApp.colorScheme;
  }
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches) {
    return "light";
  }
  return "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>("system");
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      if (saved && (saved === "dark" || saved === "light" || saved === "system")) {
        setThemeState(saved);
      }
    } catch {
      // Ignore storage errors
    }
    setSystemTheme(detectSystemTheme());
    setMounted(true);

    const webApp = getTelegramWebApp() as
      | (NonNullable<ReturnType<typeof getTelegramWebApp>> & {
          onEvent?: (event: string, cb: () => void) => void;
          offEvent?: (event: string, cb: () => void) => void;
        })
      | null;
    const onSystemChange = () => setSystemTheme(detectSystemTheme());

    webApp?.onEvent?.("themeChanged", onSystemChange);
    const media =
      typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: light)") : null;
    media?.addEventListener?.("change", onSystemChange);

    return () => {
      webApp?.offEvent?.("themeChanged", onSystemChange);
      media?.removeEventListener?.("change", onSystemChange);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = useMemo(() => {
    if (!mounted) return "dark";
    if (theme === "system") return systemTheme;
    return theme;
  }, [theme, systemTheme, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
      root.style.colorScheme = "dark";
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    }
    // Keep Telegram's header, background, and bottom bar chrome in step with the app theme.
    const webApp = getTelegramWebApp() as
      | (NonNullable<ReturnType<typeof getTelegramWebApp>> & {
          setBottomBarColor?: (color: string) => void;
        })
      | null;
    try {
      webApp?.setHeaderColor?.(TELEGRAM_CHROME[resolvedTheme]);
      webApp?.setBackgroundColor?.(TELEGRAM_CHROME[resolvedTheme]);
      webApp?.setBottomBarColor?.(TELEGRAM_CHROME[resolvedTheme]);
    } catch {
      // Older Telegram clients
    }
  }, [resolvedTheme, mounted]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }, [resolvedTheme, setTheme]);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, toggleTheme }),
    [theme, resolvedTheme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
