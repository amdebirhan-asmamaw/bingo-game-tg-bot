import type { User } from "@/features/auth/auth.types";

const DEFAULT_UPSTREAM_TIMEOUT_MS = 15_000;

export function getBackendApiUrl(): string {
  return (
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3002"
  ).replace(/\/+$/, "");
}

export async function fetchWithTimeout(
  input: string | URL,
  init?: RequestInit,
  timeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
): Promise<Response> {
  if (timeoutMs <= 0) {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init?.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onExternalAbort);
  }
}

export interface BackendEnvelope<T = unknown> {
  success?: boolean;
  data?: T;
  meta?: unknown;
  message?: string | string[];
  code?: string;
  error?: string | Record<string, unknown>;
  reason?: string | null;
  statusCode?: number;
}

export interface BackendErrorDetails {
  message: string;
  code: string | null;
  reason: string | null;
  statusCode: number | null;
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

/**
 * Unwraps NestJS HttpExceptionFilter error envelopes:
 * `{ success: false, error: { statusCode, error, message, code?, details?: { reason? }, reason? } }`
 * as well as flat `{ message, code, error, reason }` shapes.
 */
export function extractBackendErrorDetails(
  payload: unknown,
  fallback = "Authentication request failed",
): BackendErrorDetails {
  if (payload && typeof payload === "object") {
    const outer = payload as Record<string, unknown>;
    const nested =
      outer.error && typeof outer.error === "object" && !Array.isArray(outer.error)
        ? (outer.error as Record<string, unknown>)
        : outer;

    const details =
      nested.details && typeof nested.details === "object" && !Array.isArray(nested.details)
        ? (nested.details as Record<string, unknown>)
        : null;

    let message = fallback;
    if (Array.isArray(nested.message) && nested.message.length > 0) {
      message = String(nested.message[0]);
    } else if (typeof nested.message === "string" && nested.message.trim().length > 0) {
      message = nested.message.trim();
    } else if (Array.isArray(outer.message) && outer.message.length > 0) {
      message = String(outer.message[0]);
    } else if (typeof outer.message === "string" && outer.message.trim().length > 0) {
      message = outer.message.trim();
    } else if (typeof nested.error === "string" && nested.error.trim().length > 0) {
      message = nested.error.trim();
    } else if (typeof outer.error === "string" && outer.error.trim().length > 0) {
      message = outer.error.trim();
    }

    const code =
      typeof nested.code === "string" && nested.code.trim().length > 0
        ? nested.code.trim()
        : typeof outer.code === "string" && outer.code.trim().length > 0
          ? outer.code.trim()
          : null;

    const reasonCandidate =
      typeof nested.reason === "string" && nested.reason.trim().length > 0
        ? nested.reason.trim()
        : typeof details?.reason === "string" && details.reason.trim().length > 0
          ? details.reason.trim()
          : typeof outer.reason === "string" && outer.reason.trim().length > 0
            ? outer.reason.trim()
            : null;

    const statusCode =
      typeof nested.statusCode === "number"
        ? nested.statusCode
        : typeof outer.statusCode === "number"
          ? outer.statusCode
          : null;

    return {
      message,
      code,
      reason: reasonCandidate,
      statusCode,
    };
  }
  return { message: fallback, code: null, reason: null, statusCode: null };
}

export function extractBackendErrorMessage(
  payload: unknown,
  fallback = "Authentication request failed",
): string {
  return extractBackendErrorDetails(payload, fallback).message;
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

export interface DeviceMetaPayload {
  platform?: string;
  deviceLabel?: string;
  userAgent?: string;
}

export interface BackendAuthPayload {
  accessToken: string;
  refreshToken: string;
  user: User;
  bonusGranted?: boolean;
  welcomeBonusCartelasAwarded?: number;
  welcomeBonusDeniedReason?: string | null;
  linkedExistingAccount?: boolean;
}

export type RefreshSessionResult =
  | { ok: true; data: BackendAuthPayload }
  | { ok: false; blocked: true; reason: string | null }
  | { ok: false; blocked: false };

// In-flight deduplication map so concurrent server requests using the same refreshToken
// don't trigger refresh token reuse detection on NestJS.
const inFlightRefreshes = new Map<string, Promise<RefreshSessionResult>>();

export async function refreshBackendSessionDetailed(
  refreshToken: string,
  deviceId?: string,
  deviceMeta?: DeviceMetaPayload,
): Promise<RefreshSessionResult> {
  if (!refreshToken) return { ok: false, blocked: false };

  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<RefreshSessionResult> => {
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
            ...(deviceMeta?.platform ? { platform: deviceMeta.platform } : {}),
            ...(deviceMeta?.deviceLabel ? { deviceLabel: deviceMeta.deviceLabel } : {}),
            ...(deviceMeta?.userAgent ? { userAgent: deviceMeta.userAgent } : {}),
          }),
          cache: "no-store",
        },
        15_000,
      );

      const raw = await response.json().catch(() => null);
      if (!response.ok) {
        const err = extractBackendErrorDetails(raw);
        if (response.status === 403 && err.code === "USER_BLOCKED") {
          return { ok: false, blocked: true, reason: err.reason || err.message };
        }
        return { ok: false, blocked: false };
      }

      if (!raw) {
        return { ok: false, blocked: false };
      }

      const data = unwrapBackendData<BackendAuthPayload>(raw);
      if (!data?.accessToken || !data?.refreshToken) {
        return { ok: false, blocked: false };
      }

      return { ok: true, data };
    } catch {
      return { ok: false, blocked: false };
    } finally {
      inFlightRefreshes.delete(refreshToken);
    }
  })();

  inFlightRefreshes.set(refreshToken, task);
  return task;
}

export async function refreshBackendSession(
  refreshToken: string,
  deviceId?: string,
  deviceMeta?: DeviceMetaPayload,
): Promise<BackendAuthPayload | null> {
  const result = await refreshBackendSessionDetailed(refreshToken, deviceId, deviceMeta);
  return result.ok ? result.data : null;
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
