/**
 * Caches the scoped socket token so a (re)connect handshake doesn't wait on a
 * round trip to the token route every time.
 */

/** A cached token is reused only while it has more than this left. */
export const TOKEN_MIN_REMAINING_MS = 30_000;

/** `exp` of a JWT in ms, or null when it can't be decoded (browser-safe). */
export function decodeJwtExpiryMs(token: string): number | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export class SocketTokenCache {
  private token = "";
  private expiresAt = 0;
  private inflight: Promise<string> | null = null;

  constructor(
    private readonly fetcher: () => Promise<string>,
    private readonly now: () => number = Date.now,
  ) {}

  /** Cached token if still fresh, else "" (caller should `get()`). */
  public peek(): string {
    return this.token && this.expiresAt - this.now() > TOKEN_MIN_REMAINING_MS ? this.token : "";
  }

  /** Fresh token, fetching at most once concurrently. Resolves "" on failure. */
  public get(): Promise<string> {
    const cached = this.peek();
    if (cached) return Promise.resolve(cached);
    if (!this.inflight) {
      this.inflight = this.fetcher()
        .catch(() => "")
        .then((token) => {
          this.set(token);
          return token;
        })
        .finally(() => {
          this.inflight = null;
        });
    }
    return this.inflight;
  }

  public set(token: string): void {
    this.token = token;
    // Unknown expiry: trust it for a short, conservative window.
    this.expiresAt = token ? (decodeJwtExpiryMs(token) ?? this.now() + 5 * 60_000) : 0;
  }

  public clear(): void {
    this.token = "";
    this.expiresAt = 0;
  }
}
