import type { User } from "@/features/auth/auth.types";

export function getBackendApiUrl(): string {
  return (
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:4000"
  ).replace(/\/+$/, "");
}

export interface BackendEnvelope<T = unknown> {
  success?: boolean;
  data?: T;
  meta?: unknown;
  message?: string | string[];
  code?: string;
  error?: string;
  reason?: string | null;
  statusCode?: number;
}

export function unwrapBackendData<T = unknown>(payload: unknown): T {
  if (
    payload !== null &&
    typeof payload === "object" &&
    "success" in payload &&
    (payload as BackendEnvelope).success === true &&
    "data" in payload
  ) {
    return (payload as BackendEnvelope<T>).data as T;
  }
  return payload as T;
}

export function extractBackendErrorMessage(
  payload: unknown,
  fallback = "Authentication request failed",
): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record.message) && record.message.length > 0) {
      return String(record.message[0]);
    }
    if (typeof record.message === "string" && record.message.trim().length > 0) {
      return record.message;
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
      return record.error;
    }
  }
  return fallback;
}

export function parseJwtExpiryMs(accessToken: string): number {
  try {
    const parts = accessToken.split(".");
    if (parts.length < 2) {
      return Date.now() + 14 * 60_000;
    }
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = Buffer.from(base64, "base64").toString("utf8");
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
  } catch {
    // Fallback to conservative 14-minute TTL if JWT cannot be decoded
  }
  return Date.now() + 14 * 60_000;
}

export function isTelegramInitDataFresh(initData: string, maxAgeSeconds = 7200): boolean {
  try {
    const params = new URLSearchParams(initData.trim());
    const authDateStr = params.get("auth_date");
    if (!authDateStr) return false;
    const authDate = Number(authDateStr);
    if (Number.isNaN(authDate)) return false;
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Reject future-skewed timestamps (>5m) or stale launch payloads (>maxAgeSeconds)
    return authDate <= nowSeconds + 300 && nowSeconds - authDate <= maxAgeSeconds;
  } catch {
    return false;
  }
}

export interface BackendAuthPayload {
  accessToken: string;
  refreshToken: string;
  user: User;
  welcomeBonusCartelasAwarded?: number;
  welcomeBonusDeniedReason?: string | null;
}

// In-flight deduplication map so concurrent server requests using the same refreshToken
// don't trigger refresh token reuse detection on NestJS.
const inFlightRefreshes = new Map<string, Promise<BackendAuthPayload | null>>();

export async function refreshBackendSession(
  refreshToken: string,
  deviceId?: string,
): Promise<BackendAuthPayload | null> {
  if (!refreshToken) return null;

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<BackendAuthPayload | null> => {
    try {
      const response = await fetch(`${getBackendApiUrl()}/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          refreshToken,
          ...(deviceId ? { deviceId } : {}),
        }),
        cache: "no-store",
      });

      const raw = await response.json().catch(() => null);
      if (!response.ok || !raw) {
        return null;
      }

      const data = unwrapBackendData<BackendAuthPayload>(raw);
      if (!data?.accessToken || !data?.refreshToken) {
        return null;
      }

      return data;
    } catch {
      return null;
    } finally {
      inFlightRefreshes.delete(refreshToken);
    }
  })();

  inFlightRefreshes.set(refreshToken, task);
  return task;
}

export function parseTelegramInitDataPayload(initData: string) {
  const params = new URLSearchParams(initData);
  const userJson = params.get("user");
  const authDateStr = params.get("auth_date");
  const hash = params.get("hash");

  if (!userJson || !authDateStr || !hash) {
    return null;
  }

  try {
    const user = JSON.parse(userJson);
    return {
      id: Number(user.id),
      first_name: user.first_name || undefined,
      last_name: user.last_name || undefined,
      username: user.username || undefined,
      photo_url: user.photo_url || undefined,
      auth_date: Number(authDateStr),
      hash,
    };
  } catch {
    return null;
  }
}
