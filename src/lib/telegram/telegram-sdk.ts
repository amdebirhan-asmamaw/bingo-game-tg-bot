"use client";

import { useEffect, useRef } from "react";

/**
 * Safe accessor for Telegram WebApp SDK
 */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export function getTelegramWebApp() {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramEnvironment(): boolean {
  const webApp = getTelegramWebApp();
  return Boolean(webApp && webApp.initData);
}

export function getTelegramInitData(): string {
  const webApp = getTelegramWebApp();
  return webApp?.initData || "";
}

export function getTelegramUser(): TelegramUser | null {
  const webApp = getTelegramWebApp();
  return (webApp?.initDataUnsafe?.user as TelegramUser) || null;
}

/**
 * Prevents accidental modal/app closing during active live rounds
 */
export function enableClosingConfirmation() {
  const webApp = getTelegramWebApp();
  if (webApp?.enableClosingConfirmation) {
    webApp.enableClosingConfirmation();
  }
}

export function disableClosingConfirmation() {
  const webApp = getTelegramWebApp();
  if (webApp?.disableClosingConfirmation) {
    webApp.disableClosingConfirmation();
  }
}

/**
 * Opens an external HTTP(S) URL safely via Telegram WebApp.openLink with browser fallback.
 */
export function openExternalLink(url: string) {
  if (!url) return;
  const webApp = getTelegramWebApp();
  if (typeof webApp?.openLink === "function") {
    try {
      webApp.openLink(url);
      return;
    } catch {
      // Fall through to window.open
    }
  }
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/**
 * Opens a Telegram t.me link via Telegram WebApp.openTelegramLink with browser fallback.
 */
export function openTelegramLink(url: string) {
  if (!url) return;
  const webApp = getTelegramWebApp();
  if (typeof webApp?.openTelegramLink === "function") {
    try {
      webApp.openTelegramLink(url);
      return;
    } catch {
      // Fall through
    }
  }
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/**
 * Syncs Telegram viewport and safe-area insets onto :root CSS variables.
 */
export function syncTelegramViewportVars() {
  if (typeof document === "undefined") return;
  const webApp = getTelegramWebApp() as
    | (NonNullable<ReturnType<typeof getTelegramWebApp>> & {
        viewportStableHeight?: number;
        safeAreaInset?: { top?: number; bottom?: number; left?: number; right?: number };
        contentSafeAreaInset?: { top?: number; bottom?: number; left?: number; right?: number };
      })
    | null;
  if (!webApp) return;
  const root = document.documentElement;
  if (typeof webApp.viewportStableHeight === "number" && webApp.viewportStableHeight > 0) {
    root.style.setProperty("--tg-viewport-stable-height", `${webApp.viewportStableHeight}px`);
  }
  const safeBottom = webApp.safeAreaInset?.bottom;
  if (typeof safeBottom === "number" && safeBottom >= 0) {
    root.style.setProperty("--tg-safe-area-inset-bottom", `${safeBottom}px`);
  }
  const contentBottom = webApp.contentSafeAreaInset?.bottom;
  if (typeof contentBottom === "number" && contentBottom >= 0) {
    root.style.setProperty("--tg-content-safe-area-inset-bottom", `${contentBottom}px`);
  }
  const safeTop = webApp.safeAreaInset?.top;
  if (typeof safeTop === "number" && safeTop >= 0) {
    root.style.setProperty("--tg-safe-area-inset-top", `${safeTop}px`);
  }
}

type BackStackEntry = { id: number; handler: () => void };
const backButtonStack: BackStackEntry[] = [];
let nextBackEntryId = 1;
let activeTgHandler: (() => void) | null = null;

function syncBackButtonStack() {
  const webApp = getTelegramWebApp();
  if (!webApp?.BackButton) return;

  if (activeTgHandler) {
    webApp.BackButton.offClick(activeTgHandler);
    activeTgHandler = null;
  }

  const top = backButtonStack[backButtonStack.length - 1];
  if (top) {
    activeTgHandler = () => top.handler();
    webApp.BackButton.onClick(activeTgHandler);
    webApp.BackButton.show();
  } else {
    webApp.BackButton.hide();
  }
}

/**
 * Reference-counted hook to manage native Telegram BackButton across nested views/modals.
 */
export function useTelegramBackButton(onBack: () => void, visible = true) {
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!visible) return;
    const entryId = nextBackEntryId++;
    backButtonStack.push({ id: entryId, handler: () => onBackRef.current() });
    syncBackButtonStack();

    return () => {
      const idx = backButtonStack.findIndex((item) => item.id === entryId);
      if (idx !== -1) {
        backButtonStack.splice(idx, 1);
      }
      syncBackButtonStack();
    };
  }, [visible]);
}
