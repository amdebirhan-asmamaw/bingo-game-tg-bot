/** Reporting currency. The backend stores amounts without a currency field. */
export const CURRENCY = "ETB";

/**
 * Formats an amount for display, always with two decimals so a column of
 * figures lines up. Returns null for a missing amount so callers can choose
 * their own placeholder rather than printing a misleading zero.
 */
export function formatMoney(amount: number | string | null | undefined) {
  if (amount === null || amount === undefined || amount === "") return null;

  const value = Number(amount);
  if (Number.isNaN(value)) return null;

  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${CURRENCY}`;
}
