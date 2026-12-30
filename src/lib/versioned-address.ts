/** Checks of the addresses that name a version and a day, before they reach the database, which refuses other values. */

export const isVersion = (text: string) => /^[1-9]\d{0,8}$/.test(text);

/** Whether it is a date of the calendar, YYYY-MM-DD. */
export function isDate(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}
