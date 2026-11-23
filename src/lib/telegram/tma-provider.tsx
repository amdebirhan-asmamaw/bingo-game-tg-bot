"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getTelegramWebApp, TelegramUser } from "./telegram-sdk";

interface TmaContextType {
  isReady: boolean;
  isTma: boolean;
  isMock: boolean;
  user: TelegramUser | null;
  initData: string;
  startParam: string | null;
  closeApp: () => void;
  openTelegramLink: (url: string) => void;
}

const TmaContext = createContext<TmaContextType>({
  isReady: false,
  isTma: false,
  isMock: false,
  user: null,
  initData: "",
  startParam: null,
  closeApp: () => {},
  openTelegramLink: () => {},
});

function closeApp() {
  getTelegramWebApp()?.close();
}

function openTelegramLink(url: string) {
  const webApp = getTelegramWebApp();
  if (webApp?.openTelegramLink) {
    webApp.openTelegramLink(url);
  } else {
    window.open(url, "_blank");
  }
}

export function TmaProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isTma, setIsTma] = useState(false);
  const [isMock, setIsMock] = useState(false);
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [initData, setInitData] = useState("");
  const [startParam, setStartParam] = useState<string | null>(null);

  useEffect(() => {
    const webApp = getTelegramWebApp();
    const hasTgInitData = Boolean(webApp && webApp.initData && webApp.initData.length > 0);

    if (webApp && hasTgInitData) {
      try {
        webApp.ready();
        webApp.expand();

        // Header/background colors follow the app theme (see ThemeProvider).

        const tgUser = (webApp.initDataUnsafe?.user as TelegramUser) || null;
        const tgStartParam =
          (webApp.initDataUnsafe as { start_param?: string })?.start_param || null;

        setUser(tgUser);
        setInitData(webApp.initData || "");
        setStartParam(tgStartParam);
        setIsTma(true);
        setIsMock(false);
      } catch {
        // Telegram WebApp unavailable or partially initialized; continue as browser.
      }
    } else {
      // Check for dev mock mode in non-production or via URL parameter
      const isDev = process.env.NODE_ENV !== "production";
      const urlParams =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const forceMock = urlParams?.get("mock_tg") === "true";

      if (isDev || forceMock) {
        setIsMock(true);
        setIsTma(false);
        setUser({
          id: 999999999,
          first_name: "Dev Player",
          username: "dev_player",
          language_code: "am",
        });
        setStartParam(
          urlParams?.get("startapp") ||
            urlParams?.get("tgWebAppStartParam") ||
            null,
        );
      }
    }

    setIsReady(true);
  }, []);

  const value = useMemo(
    () => ({
      isReady,
      isTma,
      isMock,
      user,
      initData,
      startParam,
      closeApp,
      openTelegramLink,
    }),
    [isReady, isTma, isMock, user, initData, startParam],
  );

  return (
    <TmaContext.Provider value={value}>
      {children}
    </TmaContext.Provider>
  );
}

export function useTma() {
  return useContext(TmaContext);
}
