"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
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

        // Style the Telegram top bar to match the game aesthetic
        if (webApp.setHeaderColor) {
          webApp.setHeaderColor("#0F172A"); // Slate 900
        }
        if (webApp.setBackgroundColor) {
          webApp.setBackgroundColor("#090D16");
        }

        const tgUser = (webApp.initDataUnsafe?.user as TelegramUser) || null;
        const tgStartParam =
          (webApp.initDataUnsafe as { start_param?: string })?.start_param || null;

        setUser(tgUser);
        setInitData(webApp.initData || "");
        setStartParam(tgStartParam);
        setIsTma(true);
        setIsMock(false);
      } catch (err) {
        console.warn("[TMA] Error initializing Telegram WebApp:", err);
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

  const closeApp = () => {
    getTelegramWebApp()?.close();
  };

  const openTelegramLink = (url: string) => {
    const webApp = getTelegramWebApp();
    if (webApp?.openTelegramLink) {
      webApp.openTelegramLink(url);
    } else {
      window.open(url, "_blank");
    }
  };

  return (
    <TmaContext.Provider
      value={{
        isReady,
        isTma,
        isMock,
        user,
        initData,
        startParam,
        closeApp,
        openTelegramLink,
      }}
    >
      {children}
    </TmaContext.Provider>
  );
}

export function useTma() {
  return useContext(TmaContext);
}
