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

/** "13.12.2026" in de-CH, in Swiss time. */
export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Europe/Zurich" }).format(new Date(iso));
}
