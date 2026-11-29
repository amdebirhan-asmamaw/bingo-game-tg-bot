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

const DEFAULT_BACKEND_TIMEOUT_MS = 15_000;
const REFRESH_REUSE_GRACE_MS = 15_000;

export async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_BACKEND_TIMEOUT_MS,
): Promise<Response> {
  if (init.signal || timeoutMs <= 0) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Machine-readable error code of a backend error body (`code`, top level or nested). */
export function extractBackendErrorCode(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (typeof record.code === "string" && record.code) return record.code;
  const nested = record.error;
  if (nested && typeof nested === "object") {
    const code = (nested as Record<string, unknown>).code;
    if (typeof code === "string" && code) return code;
  }
  const message = record.message;
  if (message && typeof message === "object") {
    const code = (message as Record<string, unknown>).code;
    if (typeof code === "string" && code) return code;
  }
  return null;
}

export function extractBackendErrorMessage(
  payload: unknown,
  fallback = "Authentication request failed",
): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (record.error && typeof record.error === "object") {
      const nested = record.error as Record<string, unknown>;
      if (Array.isArray(nested.message) && nested.message.length > 0) {
        return String(nested.message[0]);
      }
      if (typeof nested.message === "string" && nested.message.trim().length > 0) {
        return nested.message;
      }
      if (typeof nested.reason === "string" && nested.reason.trim().length > 0) {
        return nested.reason;
      }
      if (typeof nested.code === "string" && nested.code.trim().length > 0) {
        return nested.code;
      }
    }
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

// In-flight deduplication + short post-rotation grace cache so overlapping or sequential
// requests sharing the same NextAuth cookie refreshToken reuse the rotated token pair
// instead of triggering backend refresh-token reuse revocation.
const inFlightRefreshes = new Map<string, Promise<BackendAuthPayload | null>>();
const completedRefreshes = new Map<
  string,
  { payload: BackendAuthPayload; expiresAt: number }
>();

function sweepCompletedRefreshes(now = Date.now()): void {
  for (const [key, entry] of completedRefreshes.entries()) {
    if (entry.expiresAt <= now) {
      completedRefreshes.delete(key);
    }
  }
}

export async function refreshBackendSession(
  refreshToken: string,
  deviceId?: string,
): Promise<BackendAuthPayload | null> {
  if (!refreshToken) return null;

  const now = Date.now();
  sweepCompletedRefreshes(now);

  const cached = completedRefreshes.get(refreshToken);
  if (cached && cached.expiresAt > now) {
    return cached.payload;
  }

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<BackendAuthPayload | null> => {
    try {
      const response = await fetchWithTimeout(
        `${getBackendApiUrl()}/auth/refresh`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            refreshToken,
            ...(deviceId ? { deviceId } : {}),
          }),
          cache: "no-store",
        },
        10_000,
      );

      const raw = await response.json().catch(() => null);
      if (!response.ok || !raw) {
        return null;
      }

      const data = unwrapBackendData<BackendAuthPayload>(raw);
      if (!data?.accessToken || !data?.refreshToken) {
        return null;
      }

      completedRefreshes.set(refreshToken, {
        payload: data,
        expiresAt: Date.now() + REFRESH_REUSE_GRACE_MS,
      });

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
