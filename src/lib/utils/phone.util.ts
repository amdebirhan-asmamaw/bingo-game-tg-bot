export const INVALID_PHONE_MESSAGE =
  "Enter a valid Ethiopian phone number (e.g., 0912345678 or 0712345678)";

export const INVALID_ETHIO_TELECOM_PHONE_MESSAGE =
  "Enter a valid Ethio Telecom number (e.g., 0912345678; 07 numbers are not supported for SMS OTP)";

/**
 * Checks if a phone number string is an Ethio Telecom mobile number (`2519xxxxxxxx`).
 * Required by backend OTP endpoints (`/auth/request-register-otp`, `/auth/request-password-reset-otp`, `/auth/telegram/request-otp`).
 */
export function isValidEthioTelecomPhone(phone: string): boolean {
  if (!phone || typeof phone !== "string") return false;
  const normalized = normalizeEthiopianPhone(phone);
  return /^2519\d{8}$/.test(normalized);
}

/**
 * Normalizes Ethiopian mobile numbers to international 2519... / 2517... format.
 * Matches backend `normalizeEthiopianPhone` logic.
 */
export function normalizeEthiopianPhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");

  if (digits.startsWith("251")) {
    return digits;
  }
  if (digits.startsWith("0")) {
    return `251${digits.slice(1)}`;
  }
  if ((digits.startsWith("9") || digits.startsWith("7")) && digits.length === 9) {
    return `251${digits}`;
  }
  return digits;
}

/**
 * Checks if a phone number string is a valid Ethiopian mobile number.
 */
export function isValidEthiopianPhone(phone: string): boolean {
  if (!phone || typeof phone !== "string") return false;
  const digits = phone.replace(/\D/g, "");
  // Accept: 09XXXXXXXX (10), 07XXXXXXXX (10), 2519XXXXXXXX (12), 2517XXXXXXXX (12), 9XXXXXXXX (9), 7XXXXXXXX (9)
  if (digits.length === 10 && (digits.startsWith("09") || digits.startsWith("07"))) {
    return true;
  }
  if (digits.length === 12 && (digits.startsWith("2519") || digits.startsWith("2517"))) {
    return true;
  }
  if (digits.length === 9 && (digits.startsWith("9") || digits.startsWith("7"))) {
    return true;
  }
  return false;
}

/**
 * Local display format: 0912345678 or 0712345678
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
