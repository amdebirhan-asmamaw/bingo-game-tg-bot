const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Short relative time ("now", "5 min. ago", "3 hr. ago", "2 days ago") using the
 * platform's Intl data for `locale`; older than a week shows the date.
 * Mirrors the mobile app's message timestamps.
 */
export function formatRelativeTime(
  value: string | number | Date,
  locale: string,
  now: number = Date.now(),
): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "";
  const diff = Math.max(0, now - time);

  if (diff < 7 * DAY) {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
    if (diff < MINUTE) return rtf.format(0, "second");
    if (diff < HOUR) return rtf.format(-Math.floor(diff / MINUTE), "minute");
    if (diff < DAY) return rtf.format(-Math.floor(diff / HOUR), "hour");
    return rtf.format(-Math.floor(diff / DAY), "day");
  }
  return new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(time);
}

export function formatDateTime(value: string | number | Date, locale: string): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time);
}
