/**
 * Where an API call goes, and how its answer is read.
 *
 * Direct mode: the browser calls the backend itself with the short-lived
 * access token (as the mobile app does), skipping the Vercel BFF hop. Only the
 * endpoints that need the HTTP-only refresh token stay on the BFF.
 *
 * Rollback: NEXT_PUBLIC_API_MODE=bff sends everything through the BFF again.
 */

export const BFF_BASE_URL = "/api/bff";

/**
 * Endpoints that need the server-held refresh token (injected by the BFF) or
 * that the BFF deliberately blocks. They always go through the BFF.
 */
const BFF_ONLY_PATHS = new Set([
  "auth/sessions",
  "auth/change-password",
  "auth/set-password",
  "auth/sessions/logout-others",
  "auth/login",
  "auth/register",
  "auth/refresh",
  "auth/logout",
  "auth/telegram/start",
  "auth/telegram/complete",
]);

/**
 * Authenticated POSTs whose 401 can be a business error (wrong current
 * password, invalid Telegram link payload) while the session is still valid.
 * Mirrors BUSINESS_401_PATHS in the BFF route.
 */
const BUSINESS_401_PATHS = new Set(["auth/change-password", "withdrawals", "auth/telegram/link"]);

export function normalizeApiPath(path: string): string {
  return path.split("?")[0].replace(/^\/+|\/+$/g, "");
}

/** The backend base URL for direct calls, or null when calls go through the BFF. */
export function resolveDirectApiBase(env: {
  apiUrl?: string;
  apiMode?: string;
  isBrowser: boolean;
}): string | null {
  if (!env.isBrowser) return null;
  if ((env.apiMode ?? "").trim().toLowerCase() === "bff") return null;
  const base = (env.apiUrl ?? "").trim().replace(/\/+$/, "");
  // Never call a plain-http or localhost backend from a deployed https page.
  return /^https:\/\//i.test(base) ? base : null;
}

export function mustUseBff(path: string): boolean {
  return BFF_ONLY_PATHS.has(normalizeApiPath(path));
}

function genericUnauthorized(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return true;
  const record = payload as Record<string, unknown>;
  const nested = record.error && typeof record.error === "object" ? (record.error as Record<string, unknown>) : null;
  const raw = nested?.message ?? record.message ?? (typeof record.error === "string" ? record.error : "");
  const message = (Array.isArray(raw) ? raw.join(" ") : String(raw ?? "")).trim().toLowerCase();
  return message === "" || message === "unauthorized";
}

/** A 401 that is a domain error, not an expired session (same rule as the BFF). */
export function isBusiness401(method: string, path: string, payload: unknown): boolean {
  return method !== "GET" && BUSINESS_401_PATHS.has(normalizeApiPath(path)) && !genericUnauthorized(payload);
}

interface Envelope {
  success?: boolean;
  data?: unknown;
  meta?: { pagination?: unknown };
}

/**
 * The backend wraps successes as `{ success: true, data, meta }`. Returns the
 * same shapes the BFF returned: `data`, or `{ items, pagination }` for
 * paginated lists.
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
