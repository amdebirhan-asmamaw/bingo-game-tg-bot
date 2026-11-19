/**
 * Non-sensitive client authentication UI preferences.
 * Note: Security credentials (accessToken, refreshToken) are NEVER stored here;
 * they live exclusively inside the server-managed HTTP-only NextAuth JWT cookie.
 */

const SIGNED_OUT_KEY = "fb_explicit_signed_out";

export const authPreferences = {
  isSignedOut(): boolean {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(SIGNED_OUT_KEY) === "true";
    } catch {
      return false;
    }
  },

  setSignedOut(signedOut: boolean): void {
    if (typeof window === "undefined") return;
    try {
      if (signedOut) {
        localStorage.setItem(SIGNED_OUT_KEY, "true");
      } else {
        localStorage.removeItem(SIGNED_OUT_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  },

  clearLegacyLocalStorageTokens(): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.removeItem("fb_access_token");
      localStorage.removeItem("fb_refresh_token");
    } catch {
      // Ignore storage errors
    }
  },
};
