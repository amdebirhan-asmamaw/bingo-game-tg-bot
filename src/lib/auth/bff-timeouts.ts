/**
 * Route-aware upstream timeout helpers for Next.js BFF and Telebirr receipt proxy.
 * Automatic deposit verification (Verify.ET submit + poll) can take 20-45s, so
 * deposit endpoints require a higher upstream timeout than standard 15s API calls.
 */

export const DEFAULT_BFF_TIMEOUT_MS = 15_000;
export const DEFAULT_BFF_DEPOSIT_CREATE_TIMEOUT_MS = 65_000;
export const DEFAULT_BFF_DEPOSIT_CHECK_TIMEOUT_MS = 50_000;
export const DEFAULT_TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS = 8_000;

const DEPOSIT_CHECK_PATH_PATTERN = /^deposits\/verification-attempts\/[^/]+\/check$/;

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

export function resolveBffUpstreamTimeoutMs(
  method: string,
  joinedPath: string,
  env: Record<string, string | undefined> = process.env,
): number {
  const upperMethod = method.toUpperCase();
  if (upperMethod === "POST" && joinedPath === "deposits") {
    return parsePositiveIntEnv(
      env.BFF_DEPOSIT_CREATE_TIMEOUT_MS,
      DEFAULT_BFF_DEPOSIT_CREATE_TIMEOUT_MS,
    );
  }
  if (upperMethod === "POST" && DEPOSIT_CHECK_PATH_PATTERN.test(joinedPath)) {
    return parsePositiveIntEnv(
      env.BFF_DEPOSIT_CHECK_TIMEOUT_MS,
      DEFAULT_BFF_DEPOSIT_CHECK_TIMEOUT_MS,
    );
  }
  return parsePositiveIntEnv(env.BFF_DEFAULT_TIMEOUT_MS, DEFAULT_BFF_TIMEOUT_MS);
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
