/** Number, time span and date formats for the UI, in the dictionary's locale (e.g. "de-CH"). */

/** "1'250 m" in de-CH. */
export function formatMeters(meters: number, locale: string): string {
  return `${formatNumber(meters, locale)} m`;
}

/**
 * "1'250" or "4.5" in de-CH. In fr-CH, Node groups with an apostrophe and Chrome with a space (December 2026), and React
 * would render the page again: Swiss numbers always get the apostrophe.
 */
export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
    .formatToParts(value)
    .map((part) => (part.type === "group" && locale.endsWith("-CH") ? "'" : part.value))
    .join("");
}

/** "4:05 h" for a time span that isn't rounded, such as travel time. */
export function formatHoursMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")} h`;
}

/** English names the month: "1/2" is January 2 to some and February 1 to others. */
const monthFormat = (locale: string) => (locale.startsWith("en") ? "short" : "numeric");

/** "Sa., 19.12." in de-CH for a date (YYYY-MM-DD). */
export function formatDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: monthFormat(locale),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "Sa., 19.12.2026" in de-CH for a date (YYYY-MM-DD) that can be years ago. */
export function formatDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: monthFormat(locale),
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** "14.12., 05:40" in de-CH, Swiss time, for when a forecast was computed (an ISO time). */
export function formatAsOf(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: monthFormat(locale),
    hour: "2-digit",
    minute: "2-digit",
    // Like the timetable's times, also in English.
    hourCycle: "h23",
    timeZone: "Europe/Zurich",
  }).format(new Date(iso));
}
