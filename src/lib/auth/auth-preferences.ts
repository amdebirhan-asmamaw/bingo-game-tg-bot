/**
 * Non-sensitive client authentication UI preferences.
 * Note: Security credentials (accessToken, refreshToken) are NEVER stored here;
 * they live exclusively inside the server-managed HTTP-only NextAuth JWT cookie.
 */

const SIGNED_OUT_KEY = "fb_explicit_signed_out";

export const authPreferences = {
  /**
   * True after an explicit logout, so silent Telegram sign-in doesn't undo it. Scoped
   * to the Telegram account that logged out: another Telegram user on the same device
   * still signs in silently.
   */
  isSignedOut(telegramUserId?: number | string | null): boolean {
    if (typeof window === "undefined") return false;
    try {
      const value = localStorage.getItem(SIGNED_OUT_KEY);
      if (!value) return false;
      if (value === "true") return true;
      return telegramUserId != null && value === `tg:${telegramUserId}`;
    } catch {
      return false;
    }
  },

  setSignedOut(signedOut: boolean, telegramUserId?: number | string | null): void {
    if (typeof window === "undefined") return;
    try {
      if (signedOut) {
        localStorage.setItem(SIGNED_OUT_KEY, telegramUserId != null ? `tg:${telegramUserId}` : "true");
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
