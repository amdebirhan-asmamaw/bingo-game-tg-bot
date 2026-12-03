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
 * Opens an external URL via Telegram's `openLink` inside the Mini App WebView.
 * Returns `false` outside Telegram so callers can fall back to standard anchor navigation.
 */
export function openExternalLink(url: string): boolean {
  const webApp = getTelegramWebApp() as
    | (ReturnType<typeof getTelegramWebApp> & {
        openLink?: (target: string, options?: { try_instant_view?: boolean }) => void;
      })
    | null;
  if (!webApp?.openLink) return false;
  try {
    webApp.openLink(url, { try_instant_view: false });
    return true;
  } catch {
    return false;
  }
}

export interface SharedTelegramContact {
  /** User approved sharing. */
  shared: boolean;
  /** Telegram-signed contact (verified by the backend); absent on older clients. */
  response?: string;
}

/** `requestContact` exists from Bot API 6.9. */
export function canRequestTelegramContact(): boolean {
  const webApp = getTelegramWebApp();
  return Boolean(webApp?.requestContact && (webApp.isVersionAtLeast?.("6.9") ?? true));
}

const REQUEST_CONTACT_TIMEOUT_MS = 25_000;

/**
 * Ask Telegram to share the user's own phone number (Telegram shows its own consent
 * dialog). The number is never typed or read by the app: the signed `response` goes
 * to the backend, and Telegram also delivers the contact to the bot chat.
 */
export function requestTelegramContact(): Promise<SharedTelegramContact> {
  const webApp = getTelegramWebApp();
  if (!webApp?.requestContact) return Promise.resolve({ shared: false });
  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome: SharedTelegramContact) => {
      if (settled) return;
      settled = true;
      clearTimeout(timerId);
      resolve(outcome);
    };

    const timerId = setTimeout(() => {
      finish({ shared: false });
    }, REQUEST_CONTACT_TIMEOUT_MS);

    try {
      webApp.requestContact((success, result) => {
        if (!success || result?.status !== "sent") {
          finish({ shared: false });
          return;
        }
        finish({ shared: true, response: result.response || undefined });
      });
    } catch {
      finish({ shared: false });
    }
  });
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

const backButtonStack: Array<{ id: symbol; onBack: () => void }> = [];

function syncBackButtonStack() {
  const webApp = getTelegramWebApp();
  if (!webApp?.BackButton) return;
  if (backButtonStack.length > 0) {
    webApp.BackButton.show();
  } else {
    webApp.BackButton.hide();
  }
}

function handleTopBackButtonClick() {
  const top = backButtonStack[backButtonStack.length - 1];
  top?.onBack();
}

let backButtonListenerAttached = false;

/**
 * Stack-managed native Telegram BackButton hook: closing nested screens/modals
 * restores any parent screen's BackButton handler instead of hiding it prematurely.
 */
export function useTelegramBackButton(onBack: () => void, visible = true) {
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    const webApp = getTelegramWebApp();
    if (!webApp?.BackButton || !visible) return;

    if (!backButtonListenerAttached) {
      backButtonListenerAttached = true;
      webApp.BackButton.onClick(handleTopBackButtonClick);
    }

    const entry = { id: Symbol("tg-back"), onBack: () => onBackRef.current() };
    backButtonStack.push(entry);
    syncBackButtonStack();

    return () => {
      const idx = backButtonStack.findIndex((item) => item.id === entry.id);
      if (idx !== -1) backButtonStack.splice(idx, 1);
      syncBackButtonStack();
      if (backButtonStack.length === 0 && backButtonListenerAttached) {
        backButtonListenerAttached = false;
        webApp.BackButton?.offClick(handleTopBackButtonClick);
      }
    };
  }, [visible]);
}
