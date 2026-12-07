/**
 * Where an API call goes, and how its answer is read.
 *
 * The browser calls the backend itself with the short-lived access token, the
 * same way the mobile app does. The only exception is the handful of session
 * endpoints that need the refresh token: it lives in the HTTP-only session
 * cookie, so those calls go through this app's session route
 * (`/api/bff/...`), which adds it on the server.
 */

/** This app's session route for the refresh-token endpoints below. */
export const SESSION_ROUTE_BASE = "/api/bff";

/**
 * Endpoints that need the server-held refresh token (added by the session route).
 * Every other path goes straight to the backend.
 */
export const SESSION_AUTH_PATHS: ReadonlySet<string> = new Set([
  "auth/sessions",
  "auth/change-password",
  "auth/set-password",
  "auth/sessions/logout-others",
]);

/**
 * Authenticated POSTs whose 401 can be a business error (wrong current
 * password, wrong PIN, invalid Telegram link payload) while the session is
 * still valid.
 */
const BUSINESS_401_PATHS = new Set(["auth/change-password", "withdrawals", "auth/telegram/link"]);

const DEFAULT_API_URL = "http://localhost:4000";

export function normalizeApiPath(path: string): string {
  return path.split("?")[0].replace(/^\/+|\/+$/g, "");
}

/** The backend base URL (NEXT_PUBLIC_API_URL) without a trailing slash. */
export function resolveApiBase(apiUrl: string | undefined): string {
  return ((apiUrl ?? "").trim() || DEFAULT_API_URL).replace(/\/+$/, "");
}

export function isSessionAuthPath(path: string): boolean {
  return SESSION_AUTH_PATHS.has(normalizeApiPath(path));
}

function genericUnauthorized(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return true;
  const record = payload as Record<string, unknown>;
  const nested = record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : null;
  const raw = nested?.message ?? record.message ?? (typeof record.error === "string" ? record.error : "");
  const message = (Array.isArray(raw) ? raw.join(" ") : String(raw ?? "")).trim().toLowerCase();
  return message === "" || message === "unauthorized";
}

/** A 401 that is a domain error, not an expired session. */
export function isBusiness401(method: string, path: string, payload: unknown): boolean {
  return method !== "GET" && BUSINESS_401_PATHS.has(normalizeApiPath(path)) && !genericUnauthorized(payload);
}

interface Envelope {
  success?: boolean;
  data?: unknown;
  meta?: { pagination?: unknown };
}

/**
 * The backend wraps successes as `{ success: true, data, meta }`. Returns
 * `data`, or `{ items, pagination }` for paginated lists.
 */
export function unwrapSuccess(payload: unknown, paginated: boolean): unknown {
  const envelope = payload as Envelope | null;
  if (!envelope || typeof envelope !== "object" || envelope.success !== true || !("data" in envelope)) {
    return payload;
  }
  if (paginated && envelope.meta?.pagination) {
    return { items: envelope.data ?? [], pagination: envelope.meta.pagination };
  }
  return envelope.data;
}
