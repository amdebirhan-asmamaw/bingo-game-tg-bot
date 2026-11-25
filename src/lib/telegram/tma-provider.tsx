"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  getTelegramWebApp,
  openTelegramLink,
  syncTelegramViewportVars,
  type TelegramUser,
} from "./telegram-sdk";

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

export function TmaProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isTma, setIsTma] = useState(false);
  const [isMock, setIsMock] = useState(false);
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [initData, setInitData] = useState("");
  const [startParam, setStartParam] = useState<string | null>(null);

  useEffect(() => {
    const webApp = getTelegramWebApp() as
      | (NonNullable<ReturnType<typeof getTelegramWebApp>> & {
          disableVerticalSwipes?: () => void;
          onEvent?: (event: string, cb: () => void) => void;
          offEvent?: (event: string, cb: () => void) => void;
        })
      | null;
    const hasTgInitData = Boolean(webApp && webApp.initData && webApp.initData.length > 0);
    const urlParams =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const urlStartParam =
      urlParams?.get("startapp") || urlParams?.get("tgWebAppStartParam") || null;

    if (webApp && hasTgInitData) {
      try {
        webApp.ready();
        webApp.expand();
        webApp.disableVerticalSwipes?.();
        syncTelegramViewportVars();

        const tgUser = (webApp.initDataUnsafe?.user as TelegramUser) || null;
        const tgStartParam =
          (webApp.initDataUnsafe as { start_param?: string })?.start_param ||
          urlStartParam ||
          null;

        setUser(tgUser);
        setInitData(webApp.initData || "");
        setStartParam(tgStartParam);
        setIsTma(true);
        setIsMock(false);
      } catch {
        // Telegram WebApp unavailable or partially initialized; continue as browser.
      }
    } else {
      const isDev = process.env.NODE_ENV !== "production";
      const forceMock = isDev && urlParams?.get("mock_tg") === "true";

      if (isDev || forceMock) {
        setIsMock(true);
        setIsTma(false);
        setUser({
          id: 999999999,
          first_name: "Dev Player",
          username: "dev_player",
          language_code: "am",
        });
      }
      if (urlStartParam) {
        setStartParam(urlStartParam);
      }
    }

    setIsReady(true);

    if (webApp && typeof webApp.onEvent === "function") {
      const onViewportOrSafeArea = () => syncTelegramViewportVars();
      webApp.onEvent("viewportChanged", onViewportOrSafeArea);
      webApp.onEvent("safeAreaChanged", onViewportOrSafeArea);
      webApp.onEvent("contentSafeAreaChanged", onViewportOrSafeArea);
      return () => {
        webApp.offEvent?.("viewportChanged", onViewportOrSafeArea);
        webApp.offEvent?.("safeAreaChanged", onViewportOrSafeArea);
        webApp.offEvent?.("contentSafeAreaChanged", onViewportOrSafeArea);
      };
    }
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

  return <TmaContext.Provider value={value}>{children}</TmaContext.Provider>;
}

export function useTma() {
  return useContext(TmaContext);
}
