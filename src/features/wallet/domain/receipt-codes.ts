/**
 * Deposit reference normalization, ported from the mobile app
 * (deposit_receipt_code.dart / cbe_manual_receipt_reference.dart).
 */
import { DEFAULT_CBE_RECEIPT_BASE_URL } from "@/config/deposit-config";

export { DEFAULT_CBE_RECEIPT_BASE_URL };

const TELEBIRR_RECEIPT_CODE_PATTERN = /^[A-Z0-9]{6,20}$/;
const CBE_RECEIPT_REFERENCE_PATTERN = /^[A-Za-z0-9-]{6,120}$/;
const GENERIC_RECEIPT_REFERENCE_PATTERN = /^[A-Z0-9-]{6,120}$/i;

export function isValidGenericReceiptReference(value: string): boolean {
  return GENERIC_RECEIPT_REFERENCE_PATTERN.test(value.trim());
}

/** Takes the code after `/receipt/` when a URL is pasted, then upper-cases. */
export function normalizeDepositReceiptCode(input: string): string {
  const trimmed = input.trim();
  if (trimmed.toLowerCase().includes("/receipt/")) {
    const parts = trimmed.split(/\/receipt\//i);
    const tail = parts[parts.length - 1]?.split("/")[0]?.split("?")[0]?.trim();
    if (tail) return tail.toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function isValidTelebirrReceiptCode(value: string): boolean {
  return TELEBIRR_RECEIPT_CODE_PATTERN.test(value);
}

export function isReceiptUrlInput(input: string): boolean {
  try {
    const url = new URL(input.trim());
    return (url.protocol === "https:" || url.protocol === "http:") && url.host.length > 0;
  } catch {
    return false;
  }
}

function effectivePort(url: URL): string {
  if (url.port) return url.port;
  return url.protocol === "https:" ? "443" : "80";
}

function pathSegments(url: URL): string[] {
  return url.pathname.split("/").filter((segment) => segment.length > 0);
}

function extractReferenceFromOfficialUrl(input: string, receiptBaseUrl: string): string | null {
  let url: URL;
  let base: URL;
  try {
    url = new URL(input);
    base = new URL(receiptBaseUrl.trim());
  } catch {
    return null;
  }

  const sameOrigin =
    url.protocol === base.protocol &&
    url.hostname.toLowerCase() === base.hostname.toLowerCase() &&
    effectivePort(url) === effectivePort(base);
  if (!sameOrigin) return null;

  for (const key of ["id", "token", "reference", "ref"]) {
    const value = url.searchParams.get(key)?.trim();
    if (value) return value;
  }

  const baseSegments = pathSegments(base);
  const candidateSegments = pathSegments(url);
  if (candidateSegments.length < baseSegments.length) return null;
  for (let i = 0; i < baseSegments.length; i += 1) {
    if (candidateSegments[i].toLowerCase() !== baseSegments[i].toLowerCase()) return null;
  }
  return candidateSegments.length > baseSegments.length
    ? decodeURIComponent(candidateSegments[baseSegments.length]).trim()
    : null;
}

/**
 * Canonical CBE reference for duplicate checks. New CBE receipt tokens are
 * case-sensitive; legacy FT references are upper-cased. Full URLs are only
 * accepted on the configured CBE receipt origin + base path.
 */
export function normalizeCbeManualReceiptReference(
  input: string,
  receiptBaseUrl: string = DEFAULT_CBE_RECEIPT_BASE_URL,
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const reference = isReceiptUrlInput(trimmed)
    ? extractReferenceFromOfficialUrl(trimmed, receiptBaseUrl || DEFAULT_CBE_RECEIPT_BASE_URL)
    : trimmed;
  if (!reference || !CBE_RECEIPT_REFERENCE_PATTERN.test(reference)) return null;
  return reference.toUpperCase().startsWith("FT") ? reference.toUpperCase() : reference;
}

/**
 * Canonical CBE reference for AUTOMATIC mode: accepts bare alphanumeric/hyphen
 * references (6..120) or extracts the token from an official CBE receipt URL,
 * upper-cased to match backend `canonicalizeDepositTransactionRef`.
 */
export function normalizeCbeAutoReceiptReference(
  input: string,
  receiptBaseUrl: string = DEFAULT_CBE_RECEIPT_BASE_URL,
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (isReceiptUrlInput(trimmed)) {
    const extracted = extractReferenceFromOfficialUrl(
      trimmed,
      receiptBaseUrl || DEFAULT_CBE_RECEIPT_BASE_URL,
    );
    if (!extracted || !GENERIC_RECEIPT_REFERENCE_PATTERN.test(extracted)) return null;
    return extracted.toUpperCase();
  }
  const upper = trimmed.toUpperCase();
  return GENERIC_RECEIPT_REFERENCE_PATTERN.test(upper) ? upper : null;
}
