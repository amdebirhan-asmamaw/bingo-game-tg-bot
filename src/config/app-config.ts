/**
 * The socket must use the page's security level: an `http://` socket URL inside the
 * HTTPS Telegram webview is blocked as mixed content, which silently leaves the app on
 * the slow polling fallback. Upgrade the scheme in that case; fall back to the API URL.
 */
export function resolveSocketUrl(
  configured: string | undefined,
  apiUrl: string | undefined,
  pageProtocol: string | undefined,
): string {
  const base = configured || apiUrl || "http://localhost:4000";
  if (pageProtocol === "https:") return base.replace(/^http:/i, "https:").replace(/^ws:/i, "wss:");
  return base;
}

export const appConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Friends Bingo",
  description: "Play real-time multiplayer Bingo directly inside Telegram",
  currency: process.env.NEXT_PUBLIC_APP_CURRENCY || "ETB",
  defaultLocale: process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "am",
  timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "Africa/Addis_Ababa",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
  /** Raw value; use `resolveSocketUrl` at connect time (needs the page protocol). */
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
  tmaUrl: process.env.NEXT_PUBLIC_TMA_URL || "http://localhost:3000",
} as const;
