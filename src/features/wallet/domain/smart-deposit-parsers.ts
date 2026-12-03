/**
 * "Smart deposit" paste parsers, ported from the mobile app
 * (telebirr_smart_deposit_parser.dart / cbe_smart_deposit_parser.dart).
 *
 * Parsers never switch the selected provider: input that clearly belongs to
 * another provider yields `wrongProvider` so the UI can warn the user.
 */
import {
  DEFAULT_CBE_RECEIPT_BASE_URL,
  isValidTelebirrReceiptCode,
  normalizeCbeManualReceiptReference,
  normalizeDepositReceiptCode,
} from "./receipt-codes";

export type SmartDepositParseResult =
  | { status: "success"; transactionRef: string; amount: string | null }
  | { status: "wrongProvider" }
  | { status: "unsupported" }
  | { status: "incomplete" };

const TELEBIRR_TRANSFERRED_AMOUNT = /You have transferred\s+ETB\s+([\d,]+(?:\.\d{1,2})?)/i;
/** Capture stops at the first non-alphanumeric, so the SMS trailing "." is excluded. */
const TELEBIRR_RECEIPT_LINK = /transactioninfo\.ethiotelecom\.et\/receipt\/([A-Za-z0-9]{6,20})/i;
/** "D" + capital + capitals/digits; case-sensitive so words like "Dear" never match. */
const TELEBIRR_SMS_CODE = /\b(D[A-Z][A-Z0-9]{6,18})\b/g;
const CBE_HOST = /mbreciept\.cbe\.com\.et|cbe\.com\.et/i;
const CBE_FT_TOKEN = /\bFT[A-Z0-9]{6,}\b/i;
const TELEBIRR_MARKER =
  /telebirr|ethiotelecom\.et|you have transferred\s+etb|\bDJ[A-Z0-9]{6,20}\b/i;

function extractTransferredAmount(text: string): string | null {
  const raw = text.match(TELEBIRR_TRANSFERRED_AMOUNT)?.[1]?.replace(/,/g, "").trim();
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function findTelebirrTransactionCode(text: string): string | null {
  const fromLink = text.match(TELEBIRR_RECEIPT_LINK)?.[1];
  if (fromLink) return fromLink;
  for (const match of text.matchAll(TELEBIRR_SMS_CODE)) {
    if (/\d/.test(match[1])) return match[1];
  }
  return null;
}

function looksLikeCbeInput(text: string): boolean {
  if (CBE_HOST.test(text)) return true;
  const lower = text.toLowerCase();
  if (lower.includes("commercial bank of ethiopia")) return true;
  return (
    CBE_FT_TOKEN.test(text) &&
    !/\bD[A-Z][A-Z0-9]{6,18}\b/.test(text) &&
    !lower.includes("telebirr") &&
    !lower.includes("you have transferred")
  );
}

function isUrlOrBareCode(text: string): boolean {
  if (/\s/.test(text)) return false;
  const lower = text.toLowerCase();
  if (lower.startsWith("http://") || lower.startsWith("https://")) return true;
  return /^[A-Za-z0-9]{6,20}$/.test(text);
}

/** Accepts a full Telebirr SMS, an official receipt URL, or a bare receipt code. */
export function parseTelebirrSmartDepositInput(raw: string): SmartDepositParseResult {
  const text = raw.trim();
  if (!text) return { status: "incomplete" };
  if (looksLikeCbeInput(text)) return { status: "wrongProvider" };

  const amount = extractTransferredAmount(text);
  const code = findTelebirrTransactionCode(text);
  if (code) {
    const normalized = normalizeDepositReceiptCode(code);
    if (isValidTelebirrReceiptCode(normalized)) {
      return { status: "success", transactionRef: normalized, amount };
    }
  }

  if (isUrlOrBareCode(text)) {
    const normalized = normalizeDepositReceiptCode(text);
    return isValidTelebirrReceiptCode(normalized)
      ? { status: "success", transactionRef: normalized, amount }
      : { status: "incomplete" };
  }

  if (amount !== null || text.toLowerCase().includes("telebirr")) {
    return { status: "incomplete" };
  }
  return { status: "unsupported" };
}

function looksLikeUnverifiedCbeMessage(text: string): boolean {
  if (text.includes("\n")) return true;
  if (text.length > 80 && text.includes(" ")) return true;
  const lower = text.toLowerCase();
  return (
    lower.includes("transferred") ||
    lower.includes("debited") ||
    lower.includes("credited") ||
    lower.includes("dear ")
  );
}

/** Accepts an official CBE receipt URL or a bare FT / receipt token (full SMS unsupported). */
export function parseCbeSmartDepositInput(
  raw: string,
  receiptBaseUrl: string = DEFAULT_CBE_RECEIPT_BASE_URL,
): SmartDepositParseResult {
  const text = raw.trim();
  if (!text) return { status: "incomplete" };
  if (TELEBIRR_MARKER.test(text)) return { status: "wrongProvider" };
  if (looksLikeUnverifiedCbeMessage(text)) return { status: "unsupported" };
  const normalized = normalizeCbeManualReceiptReference(text, receiptBaseUrl);
  return normalized
    ? { status: "success", transactionRef: normalized, amount: null }
    : { status: "incomplete" };
}
