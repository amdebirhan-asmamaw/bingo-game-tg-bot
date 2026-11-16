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
 * Hook to manage native Telegram BackButton with stable callback ref
 */
export function useTelegramBackButton(onBack: () => void, visible = true) {
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp?.BackButton) return;

    const handler = () => onBackRef.current();

    if (visible) {
      webApp.BackButton.show();
      webApp.BackButton.onClick(handler);
    } else {
      webApp.BackButton.hide();
    }

    return () => {
      webApp.BackButton.offClick(handler);
      webApp.BackButton.hide();
    };
  }, [visible]);
}
