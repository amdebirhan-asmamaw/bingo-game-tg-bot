/**
 * Fixed per-transaction amount bounds (ETB) and form validators.
 * Ported from the mobile app (wallet_amount_limits.dart / wallet_validation_utils.dart);
 * the backend enforces the same bounds.
 *
 * Validators return a translation key (in the `walletFlow` namespace) plus values,
 * or `null` when the input is valid.
 */

export const DEPOSIT_MIN = 10;
export const DEPOSIT_MAX = 10_000;
export const WITHDRAW_MIN = 500;
export const WITHDRAW_MAX = 10_000;

export const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
const AMOUNT_TYPING_PATTERN = /^\d+\.?\d{0,2}$/;

export interface ValidationError {
  key: string;
  values?: Record<string, string | number>;
}

export function formatLimit(amount: number): string {
  return Math.round(amount).toLocaleString("en-US");
}

export function tryParseAmount(value: string | null | undefined): number | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed || !AMOUNT_PATTERN.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Input filter for amount fields: digits with up to 2 decimals and never above `max`.
 * Returns the accepted value, or the previous value when the edit is rejected.
 */
export function filterAmountInput(next: string, previous: string, max: number): string {
  if (next === "") return next;
  if (!AMOUNT_TYPING_PATTERN.test(next)) return previous;
  if (next.endsWith(".")) return next;
  const parsed = Number(next);
  return Number.isFinite(parsed) && parsed > max ? previous : next;
}

function validateAmountShape(value: string): ValidationError | number {
  const trimmed = value.trim();
  if (!trimmed) return { key: "validatorAmountRequired" };
  if (!AMOUNT_PATTERN.test(trimmed)) return { key: "validatorAmountInvalid" };
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return { key: "validatorAmountPositive" };
  return parsed;
}

export function validateDepositAmount(value: string): ValidationError | null {
  const result = validateAmountShape(value);
  if (typeof result !== "number") return result;
  if (result < DEPOSIT_MIN) {
    return { key: "validatorDepositAmountMin", values: { amount: formatLimit(DEPOSIT_MIN) } };
  }
  if (result > DEPOSIT_MAX) {
    return { key: "validatorDepositAmountMax", values: { amount: formatLimit(DEPOSIT_MAX) } };
  }
  return null;
}

export function validateWithdrawAmount(
  value: string,
  availableBalance: number | null | undefined,
): ValidationError | null {
  const result = validateAmountShape(value);
  if (typeof result !== "number") return result;
  if (result < WITHDRAW_MIN) {
    return { key: "validatorWithdrawAmountMin", values: { amount: formatLimit(WITHDRAW_MIN) } };
  }
  if (result > WITHDRAW_MAX) {
    return { key: "validatorWithdrawAmountMax", values: { amount: formatLimit(WITHDRAW_MAX) } };
  }
  if (availableBalance != null && result > availableBalance) {
    return { key: "withdrawAmountExceedsAvailable" };
  }
  return null;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Compare phones on their last 9 digits, ignoring 251 / 0 prefixes. */
export function normalizePhoneKey(phone: string): string {
  const digits = digitsOnly(phone);
  if (digits.startsWith("251") && digits.length >= 12) return digits.slice(-9);
  if (digits.startsWith("0") && digits.length >= 10) return digits.slice(-9);
  return digits;
}

export function phonesMatch(a: string, b: string): boolean {
  const left = normalizePhoneKey(a);
  const right = normalizePhoneKey(b);
  if (!left || !right) return false;
  return left === right || left.endsWith(right) || right.endsWith(left);
}

export function isOtherTelebirrNumber(ownPhone: string | null | undefined, entered: string): boolean {
  const own = ownPhone?.trim() ?? "";
  const value = entered.trim();
  if (!own || !value) return false;
  return !phonesMatch(own, value);
}

/** Converts +2519… / 2519… into the local 09… form expected by the payout team. */
export function toLocalEthiopianPhone(phone: string | null | undefined): string {
  const digits = digitsOnly(phone ?? "");
  if (digits.startsWith("251") && digits.length === 12) return `0${digits.slice(3)}`;
  return digits;
}

export function validateTelebirrReceiver(value: string): ValidationError | null {
  const trimmed = value.trim();
  if (!trimmed) return { key: "withdrawReceiverPhoneRequired" };
  if (!/^\d{10,15}$/.test(trimmed)) return { key: "validatorPhoneInvalid" };
  return null;
}

export function validateCbeReceiver(value: string): ValidationError | null {
  const trimmed = value.trim();
  if (!trimmed) return { key: "withdrawReceiverAccountRequired" };
  const digits = digitsOnly(trimmed);
  if (digits !== trimmed) return { key: "withdrawCbeDigitsOnly" };
  if (!digits.startsWith("1000")) return { key: "withdrawCbeStartsWith1000" };
  if (digits.length < 5) return { key: "withdrawCbeFullAccount" };
  return null;
}

export function validatePassword(value: string): ValidationError | null {
  if (value.length < 6 || value.length > 72) {
    return { key: "validatorPasswordLength" };
  }
  return null;
}
