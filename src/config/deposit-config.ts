/**
 * Shared deposit defaults and server-side Telebirr receipt URL resolver.
 * Settlement bank/Telebirr accounts come dynamically from `Friends-bingo-backend`
 * (`GET /deposits/config`), matching `friends-bingo-mobile`.
 */

export const DEFAULT_TELEBIRR_RECEIPT_BASE_URL =
  "https://transactioninfo.ethiotelecom.et/receipt";

export const DEFAULT_CBE_RECEIPT_BASE_URL =
  "https://mbreciept.cbe.com.et/receipt";

export function resolveTelebirrReceiptBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = (env.TELEBIRR_RECEIPT_BASE_URL ?? "").trim();
  return (configured || DEFAULT_TELEBIRR_RECEIPT_BASE_URL).replace(/\/+$/, "");
}

export interface ChekiConfig {
  baseUrl: string;
  apiKey: string;
}

/**
 * The self-hosted cheki verification service. Ethio Telecom only answers
 * Ethiopian IPs, so hosted deployments (Vercel) look Telebirr receipts up
 * through cheki running on an Ethiopian network. Without it the route fetches
 * the receipt page directly (works only when the server runs in Ethiopia).
 */
export function resolveChekiConfig(
  env: Record<string, string | undefined> = process.env,
): ChekiConfig | null {
  const baseUrl = (env.CHEKI_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const apiKey = (env.CHEKI_API_KEY ?? "").trim();
  return baseUrl && apiKey ? { baseUrl, apiKey } : null;
}
