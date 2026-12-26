/** Number, time span and date formats for the UI, in the dictionary's locale (e.g. "de-CH"). */

/** "1'250 m" in de-CH. */
export function formatMeters(meters: number, locale: string): string {
  return `${formatNumber(meters, locale)} m`;
}

/** "1'250" or "4.5" in de-CH. */
export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

/** "4:05 h" for a time span that isn't rounded, such as travel time. */
export function formatHoursMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h`;
}

/** "Sa., 19.12." in de-CH for a date (YYYY-MM-DD). */
export function formatDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "Sa., 19.12.2026" in de-CH for a date (YYYY-MM-DD) that can be years ago. */
export function formatDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "14.12., 05:40" in de-CH, Swiss time, for when a forecast was computed (an ISO time). */
export function formatAsOf(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Zurich",
  }).format(new Date(iso));
}
