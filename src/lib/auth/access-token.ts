import { SocketTokenCache } from "@/lib/socket/socket-token-cache";
import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";

/**
 * The backend access token for the browser, shared by the socket handshake and
 * direct API calls (the browser calls the backend itself, like the mobile app).
 *
 * It comes from `/api/auth/socket-token`, which reads the HTTP-only session
 * cookie on the server, refreshes it when needed and never exposes the refresh
 * token. One fetch serves the socket and every API call until it nears expiry.
 */

const TOKEN_ROUTE = "/api/auth/socket-token";
const TOKEN_FETCH_TIMEOUT_MS = 5_000;
const INIT_DATA_MAX_AGE_SECONDS = 86_400;

/** Fresh Telegram initData lets the token route re-authenticate a lost session. */
export function freshTelegramInitData(maxAgeSeconds = INIT_DATA_MAX_AGE_SECONDS): string | null {
  if (typeof window === "undefined") return null;
  const initData = getTelegramInitData();
  if (!initData) return null;
  try {
    const authDate = Number(new URLSearchParams(initData).get("auth_date"));
    if (!Number.isFinite(authDate)) return null;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return authDate <= nowSeconds + 300 && nowSeconds - authDate <= maxAgeSeconds ? initData : null;
  } catch {
    return null;
  }
}

async function fetchToken(forceRefresh: boolean): Promise<string> {
  if (typeof window === "undefined") return "";
  const headers: Record<string, string> = {};
  const initData = freshTelegramInitData();
  if (initData) headers["x-telegram-init-data"] = initData;
  try {
    const response = await fetch(`${TOKEN_ROUTE}${forceRefresh ? "?refresh=1" : ""}`, {
      method: "GET",
      headers,
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(TOKEN_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) return "";
    const body = (await response.json().catch(() => null)) as { token?: string } | null;
    return body?.token || "";
  } catch {
    return "";
  }
}

/**
 * A signed-out visitor gets "" from the token route. Remember that for a while,
 * or every API call would first re-ask the server for a token it doesn't have.
 * Login and logout clear it (the socket service calls `clear()` on auth changes).
 */
export const NO_SESSION_TTL_MS = 60_000;

class AccessTokenStore {
  private readonly cache = new SocketTokenCache(() => fetchToken(false));
  private refreshing: Promise<string> | null = null;
  private noSessionUntil = 0;

  constructor(private readonly now: () => number = Date.now) {}

  /** Cached token if still fresh, else "". */
  peek(): string {
    return this.cache.peek();
  }

  /** A usable token, fetched at most once concurrently. "" when signed out. */
  get(): Promise<string> {
    if (this.refreshing) return this.refreshing;
    const cached = this.cache.peek();
    if (cached) return Promise.resolve(cached);
    if (this.now() < this.noSessionUntil) return Promise.resolve("");
    return this.cache.get().then((token) => this.remember(token));
  }

  private remember(token: string): string {
    this.noSessionUntil = token ? 0 : this.now() + NO_SESSION_TTL_MS;
    return token;
  }

  /**
   * The backend rejected the token: ask the server to refresh it from the
   * cookie even if the cookie still thinks it is fresh. Concurrent callers
   * share one refresh.
   */
  refresh(): Promise<string> {
    if (!this.refreshing) {
      this.cache.clear();
      this.refreshing = fetchToken(true)
        .then((token) => {
          this.cache.set(token);
          return this.remember(token);
        })
        .finally(() => {
          this.refreshing = null;
        });
    }
    return this.refreshing;
  }

  /** Login / logout: forget both the token and a remembered "no session". */
  clear(): void {
    this.cache.clear();
    this.noSessionUntil = 0;
  }
}

export const accessToken = new AccessTokenStore();
