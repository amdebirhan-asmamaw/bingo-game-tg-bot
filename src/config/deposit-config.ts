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

export interface TelebirrReceiptSource {
  /** Base URL; the receipt code is appended as the last path segment. */
  baseUrl: string;
  headers: Record<string, string>;
}

/**
 * Where the server-side receipt route reads Telebirr receipts from.
 *
 * Ethio Telecom only answers Ethiopian IPs, so a hosted deployment (Vercel)
 * goes through the cheki passthrough running on an Ethiopian network
 * (`CHEKI_BASE_URL`, plus `CHEKI_API_KEY` only if the passthrough requires
 * one). It returns the official page unchanged, so parsing and validation stay
 * here. Without it the page is fetched directly.
 */
export function resolveTelebirrReceiptSource(
  env: Record<string, string | undefined> = process.env,
): TelebirrReceiptSource {
  const chekiUrl = (env.CHEKI_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const chekiKey = (env.CHEKI_API_KEY ?? "").trim();
  if (chekiUrl) {
    return {
      baseUrl: `${chekiUrl}/telebirr/receipt`,
      // X-Api-Key too: some shared hosts strip the Authorization header.
      headers: chekiKey ? { Authorization: `Bearer ${chekiKey}`, "X-Api-Key": chekiKey } : {},
    };
  }
  return { baseUrl: resolveTelebirrReceiptBaseUrl(env), headers: {} };
}
