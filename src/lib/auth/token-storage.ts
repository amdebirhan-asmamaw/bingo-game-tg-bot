/**
 * Resilient Token Storage implementing unified interface across SSR,
 * localStorage, and optional Telegram CloudStorage synchronization.
 */

const ACCESS_TOKEN_KEY = "fb_access_token";
const REFRESH_TOKEN_KEY = "fb_refresh_token";

// In-memory fallback store for SSR or private browser contexts
const memoryStore = new Map<string, string>();

function safeGet(key: string): string | null {
  if (typeof window === "undefined") {
    return memoryStore.get(key) || null;
  }
  try {
    return localStorage.getItem(key) ?? memoryStore.get(key) ?? null;
  } catch {
    return memoryStore.get(key) || null;
  }
}

function safeSet(key: string, value: string): void {
  memoryStore.set(key, value);
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`[TokenStorage] Failed to save ${key} to localStorage:`, err);
  }

  // Best-effort background sync to Telegram CloudStorage if available
  try {
    const cloudStorage = (window as unknown as { Telegram?: { WebApp?: { CloudStorage?: { setItem?: (k: string, v: string) => void } } } })
      ?.Telegram?.WebApp?.CloudStorage;
    if (cloudStorage && typeof cloudStorage.setItem === "function") {
      cloudStorage.setItem(key, value);
    }
  } catch {
    // Ignore CloudStorage sync errors
  }
}

function safeRemove(key: string): void {
  memoryStore.delete(key);
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore removal error
  }

  try {
    const cloudStorage = (window as unknown as { Telegram?: { WebApp?: { CloudStorage?: { removeItem?: (k: string) => void } } } })
      ?.Telegram?.WebApp?.CloudStorage;
    if (cloudStorage && typeof cloudStorage.removeItem === "function") {
      cloudStorage.removeItem(key);
    }
  } catch {
    // Ignore CloudStorage removal errors
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    return safeGet(ACCESS_TOKEN_KEY);
  },

  setAccessToken(token: string): void {
    safeSet(ACCESS_TOKEN_KEY, token);
  },

  getRefreshToken(): string | null {
    return safeGet(REFRESH_TOKEN_KEY);
  },

  setRefreshToken(token: string): void {
    safeSet(REFRESH_TOKEN_KEY, token);
  },

  setTokens(accessToken: string, refreshToken: string): void {
    this.setAccessToken(accessToken);
    this.setRefreshToken(refreshToken);
  },

  clearTokens(): void {
    safeRemove(ACCESS_TOKEN_KEY);
    safeRemove(REFRESH_TOKEN_KEY);
  },
};
