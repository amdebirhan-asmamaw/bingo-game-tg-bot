import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

export const INVALID_PHONE_MESSAGE =
  "Enter a valid international phone number with country code (e.g. +1 555-0199)";

/**
 * Validates international E.164 phone numbers.
 */
export const phoneSchema = z
  .string()
  .min(1, "Phone number is required")
  .refine((val) => {
    if (!val) return false;
    try {
      return isValidPhoneNumber(val);
    } catch {
      return false;
    }
  }, INVALID_PHONE_MESSAGE);

/**
 * Backward compatibility aliases.
 */
export const ethiopianPhoneSchema = phoneSchema;
export function toNationalEthiopianPhone(phone: unknown): string {
  if (typeof phone !== "string") return "";
  return phone;
}
