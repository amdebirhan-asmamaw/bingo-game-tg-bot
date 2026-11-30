/**
 * Reporting and operational currency.
 * In production, all balances and transactions are stored as minor units (santim / cents)
 * to prevent IEEE 754 floating-point rounding errors.
 * 1 ETB = 100 Santim (minor units).
 */
export const CURRENCY = "ETB";
export const MINOR_UNITS_PER_BIRR = 100;

/**
 * Converts minor units (santim / cents) to standard Birr
 */
export function centsToBirr(cents: number): number {
  return Math.floor(cents) / MINOR_UNITS_PER_BIRR;
}

/**
 * Converts standard Birr to minor units (santim / cents) as an integer
 */
export function birrToCents(birr: number): number {
  return Math.round(birr * MINOR_UNITS_PER_BIRR);
}

/**
 * Formats an amount given in minor units (santim) into a display string
 */
export function formatMoneyFromCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return `0.00 ${CURRENCY}`;
  const birr = centsToBirr(cents);
  return `${birr.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${CURRENCY}`;
}

/**
 * Formats an amount for display, always with two decimals so columns line up.
 * Returns null for missing/empty amount.
 */
export function formatMoney(amount: number | string | null | undefined): string | null {
  if (amount === null || amount === undefined || amount === "") return null;

  const value = Number(amount);
  if (Number.isNaN(value)) return null;

  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${CURRENCY}`;
}

/**
 * Display an amount in birr the way the app shows prizes and balances:
 * "1,250 ETB", "12.5 ETB" (up to 2 decimals, no forced trailing zeros).
 * The single formatter for UI amounts; missing / invalid values show as 0.
 */
export function formatEtb(amount: number | string | null | undefined): string {
  const value = Number(amount ?? 0);
  return `${(Number.isFinite(value) ? value : 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${CURRENCY}`;
}
