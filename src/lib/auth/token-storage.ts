/**
 * Secure Token Storage with In-Memory Access Token & Isolated Refresh Token
 * 
 * Security enhancements:
 * 1. Access tokens are stored ONLY in memory to mitigate XSS exfiltration of financial credentials.
 * 2. Refresh tokens are persisted in localStorage for multi-day session continuity.
 * 3. Telegram CloudStorage sync is completely removed to prevent session collision & false token reuse detection across devices.
 * 4. Explicit signed-out state is tracked so logout is respected across app reloads.
 */

const REFRESH_TOKEN_KEY = "fb_refresh_token";
const SIGNED_OUT_KEY = "fb_explicit_signed_out";

// In-memory access token (XSS protection: never stored in persistent disk storage)
let inMemoryAccessToken: string | null = null;

// Listeners for token updates (used by proactive refresh and socket re-auth)
type TokenListener = (token: string | null) => void;
const tokenListeners = new Set<TokenListener>();

function notifyTokenListeners(token: string | null): void {
  tokenListeners.forEach((listener) => {
    try {
      listener(token);
    } catch (err) {
      console.error("[TokenStorage] Listener error:", err);
    }
  });
}

function safeGet(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, value);
  } catch (err) {
    console.warn(`[TokenStorage] Failed to save ${key} to localStorage:`, err);
  }
}

function safeRemove(key: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore removal error
  }
}

export const tokenStorage = {
  getAccessToken(): string | null {
    return inMemoryAccessToken;
  },

  setAccessToken(token: string | null): void {
    inMemoryAccessToken = token;
    notifyTokenListeners(token);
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
    this.clearSignedOut();
  },

  clearTokens(): void {
    inMemoryAccessToken = null;
    safeRemove(REFRESH_TOKEN_KEY);
    notifyTokenListeners(null);
  },

  isSignedOut(): boolean {
    return safeGet(SIGNED_OUT_KEY) === "true";
  },

  setSignedOut(signedOut: boolean): void {
    if (signedOut) {
      safeSet(SIGNED_OUT_KEY, "true");
      this.clearTokens();
    } else {
      safeRemove(SIGNED_OUT_KEY);
    }
  },

  clearSignedOut(): void {
    safeRemove(SIGNED_OUT_KEY);
  },

  onTokenChange(listener: TokenListener): () => void {
    tokenListeners.add(listener);
    return () => {
      tokenListeners.delete(listener);
    };
  },
};
