/** Number and duration formats for the UI, in the dictionary's locale (e.g. "de-CH"). */

/** "6.5 h", or "7 h" for whole hours (durations are rounded to the half hour). */
export function formatDuration(minutes: number, locale: string): string {
  return `${formatNumber(minutes / 60, locale)} h`;
}

/** "1'250 m" in de-CH. */
export function formatMetres(metres: number, locale: string): string {
  return `${formatNumber(metres, locale)} m`;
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
