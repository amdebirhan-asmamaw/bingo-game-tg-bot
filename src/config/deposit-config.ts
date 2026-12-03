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
