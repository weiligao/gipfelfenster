/**
 * Links into the SBB timetable, as SBB's guide "Deep Linking SBB Fahrplan" describes:
 * `https://www.sbb.ch/de?stops=[…]&date="YYYY-MM-DD"&time="HH:MM"`, URL-encoded.
 */

export interface LinkStop {
  /** Swiss stop number, e.g. "8503000". */
  id: string;
  name: string;
}

/** "HH:MM" for minutes after midnight; times past midnight wrap to the next day's clock. */
export function clockTime(minutes: number): string {
  const day = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, "0")}:${String(day % 60).padStart(2, "0")}`;
}

/** A trip from `from` to `to` on `date` (YYYY-MM-DD), departing around `minutes`. */
export function sbbLink(from: LinkStop, to: LinkStop, date: string, minutes: number): string {
  const stops = [from, to].map((stop) => ({ value: stop.id, type: "ID", label: stop.name }));
  const params = [
    `stops=${encodeURIComponent(JSON.stringify(stops))}`,
    `date=${encodeURIComponent(`"${date}"`)}`,
    `time=${encodeURIComponent(`"${clockTime(minutes)}"`)}`,
  ];
  return `https://www.sbb.ch/de?${params.join("&")}`;
}
