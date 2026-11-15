"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { getTelegramWebApp, TelegramUser } from "./telegram-sdk";

interface TmaContextType {
  isReady: boolean;
  isTma: boolean;
  user: TelegramUser | null;
  initData: string;
  closeApp: () => void;
  openTelegramLink: (url: string) => void;
}

const TmaContext = createContext<TmaContextType>({
  isReady: false,
  isTma: false,
  user: null,
  initData: "",
  closeApp: () => {},
  openTelegramLink: () => {},
});

export function TmaProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isTma, setIsTma] = useState(false);
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [initData, setInitData] = useState("");

  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (webApp) {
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
        setUser(tgUser);
        setInitData(webApp.initData || "");
        setIsTma(Boolean(webApp.initData));
      } catch (err) {
        console.warn("Error initializing Telegram WebApp:", err);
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
        user,
        initData,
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
