import { appConfig } from "@/config/app-config";

/**
 * Formats a UTC date string from the backend into the application's global timezone (EAT).
 */
export function formatToLocalTime(utcDateString: string | Date | null | undefined): string {
  if (!utcDateString) return "N/A";
  
  const date = new Date(utcDateString);
  if (isNaN(date.getTime())) return "Invalid Date";
  
  return new Intl.DateTimeFormat('en-US', {
    timeZone: appConfig.timezone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Explicit alias to ensure the timezone is strictly EAT, relying on the global config.
 */
export function formatToEthiopianTime(utcDateString: string | Date | null | undefined): string {
  return formatToLocalTime(utcDateString);
}

/**
 * Formats a date specifically for data tables where concise display is preferred (includes time).
 * Enforces the global application timezone.
 */
export function formatTableDateTime(utcDateString: string | Date | null | undefined): string {
  if (!utcDateString) return "N/A";
  
  const date = new Date(utcDateString);
  if (isNaN(date.getTime())) return "Invalid Date";
  
  return new Intl.DateTimeFormat('en-US', {
    timeZone: appConfig.timezone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Safely parses and converts date input (e.g. YYYY-MM-DD from an HTML date picker) into an ISO string.
 * Returns undefined for empty or invalid inputs so clean query params are sent without validation errors.
 */
export function formatToISOString(
  dateInput: string | Date | null | undefined,
  endOfDay = false,
): string | undefined {
  if (!dateInput) return undefined;
  const str = typeof dateInput === "string" ? dateInput.trim() : dateInput;
  if (!str) return undefined;

  const date = new Date(str);
  if (isNaN(date.getTime())) return undefined;

  if (endOfDay && typeof str === "string" && !str.includes("T") && !str.includes(":")) {
    date.setHours(23, 59, 59, 999);
  } else if (!endOfDay && typeof str === "string" && !str.includes("T") && !str.includes(":")) {
    date.setHours(0, 0, 0, 0);
  }

  return date.toISOString();
}

/**
 * Formats a timestamp into a human-readable relative time string (e.g. "5m ago", "2h 15m ago", "3d ago").
 */
export function formatRelativeTimeAgo(
  dateInput: string | Date | null | undefined,
  fallback = "Recently",
): string {
  if (!dateInput) return fallback;

  const date = new Date(dateInput);
  const time = date.getTime();
  if (Number.isNaN(time)) return fallback;

  const diffMs = Date.now() - time;
  if (diffMs < 0) return "Just now";

  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    const remMins = diffMins % 60;
    return remMins > 0 ? `${diffHours}h ${remMins}m ago` : `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

/**
 * Backwards-compatible alias for formatRelativeTimeAgo.
 */
export const getRelativeTimeAgo = formatRelativeTimeAgo;

/**
 * Formats elapsed duration from a start date (e.g. for en-route trips: "En route for 45m", "En route for 2h 15m").
 */
export function formatElapsedDuration(
  startDate: string | Date | null | undefined,
  prefix = "En route for ",
  fallback = "In transit",
): string {
  if (!startDate) return fallback;

  const date = new Date(startDate);
  const time = date.getTime();
  if (Number.isNaN(time)) return fallback;

  const diffMs = Date.now() - time;
  if (diffMs < 0) return fallback;

  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 60) {
    return `${prefix}${Math.max(1, diffMins)}m`;
  }

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) {
    const remMins = diffMins % 60;
    return `${prefix}${diffHours}h ${remMins}m`;
  }

  const diffDays = Math.floor(diffHours / 24);
  const remHours = diffHours % 24;
  return `${prefix}${diffDays}d ${remHours}h`;
}

/**
 * Backwards-compatible alias for formatElapsedDuration.
 */
export const getTransitDuration = formatElapsedDuration;

