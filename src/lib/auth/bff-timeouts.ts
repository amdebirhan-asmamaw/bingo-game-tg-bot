/**
 * Upstream timeouts for this app's server routes: the session route (refresh-token
 * endpoints) and the Telebirr receipt lookup.
 */

export const DEFAULT_SESSION_ROUTE_TIMEOUT_MS = 15_000;
export const DEFAULT_TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS = 8_000;

export function parsePositiveIntEnv(
  raw: string | undefined,
  fallback: number,
  min = 1_000,
  max = 120_000,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}

/** Timeout for the session route's backend call (BFF_DEFAULT_TIMEOUT_MS, default 15s). */
export function resolveSessionRouteTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  return parsePositiveIntEnv(env.BFF_DEFAULT_TIMEOUT_MS, DEFAULT_SESSION_ROUTE_TIMEOUT_MS);
}

export function resolveTelebirrReceiptFetchTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  return parsePositiveIntEnv(
    env.TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS,
    DEFAULT_TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS,
    1_000,
    30_000,
  );
}
