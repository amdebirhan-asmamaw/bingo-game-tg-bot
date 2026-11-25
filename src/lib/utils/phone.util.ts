export const INVALID_PHONE_MESSAGE =
  "Enter a valid Ethio Telecom phone number (e.g., 0912345678)";

/**
 * Normalizes Ethiopian mobile numbers to international 2519... format.
 * Matches backend `normalizeEthiopianPhone` / `ETHIO_TELECOM_MOBILE` (`^2519\d{8}$`).
 */
export function normalizeEthiopianPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");

  if (digits.startsWith("251")) {
    return digits;
  }
  if (digits.startsWith("0")) {
    return `251${digits.slice(1)}`;
  }
  if (digits.startsWith("9") && digits.length === 9) {
    return `251${digits}`;
  }
  return digits;
}

/**
 * Checks if a phone number string is a valid Ethio Telecom mobile number
 * accepted by backend OTP and auth endpoints (`^2519\d{8}$`).
 */
export function isValidEthiopianPhone(phone: string): boolean {
  if (!phone || typeof phone !== "string") return false;
  const normalized = normalizeEthiopianPhone(phone);
  return /^2519\d{8}$/.test(normalized);
}

/**
 * Local display format: 0912345678
 */
export function toLocalEthiopianPhone(phone: string): string {
  const normalized = normalizeEthiopianPhone(phone);
  if (normalized.startsWith("251") && normalized.length >= 12) {
    return `0${normalized.slice(3)}`;
  }
  return normalized;
}

/**
 * Mask for privacy display: 0912****78
 */
export function maskEthiopianPhone(phone: string): string {
  const local = toLocalEthiopianPhone(phone);
  if (local.length <= 4) {
    return local;
  }
  if (local.length >= 10) {
    return `${local.slice(0, 4)}****${local.slice(-2)}`;
  }
  return `${local.slice(0, 4)}${"*".repeat(local.length - 4)}`;
}

export function toNationalEthiopianPhone(phone: unknown): string {
  if (typeof phone !== "string") return "";
  return toLocalEthiopianPhone(phone);
}
