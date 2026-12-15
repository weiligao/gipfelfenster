import { clockTime, type TravelStop } from "./stop";

/**
 * A link into SBB's timetable for one journey, in the format SBB's guide "Deep Linking SBB
 * Fahrplan" describes: `https://www.sbb.ch/de?stops=[…]&date="YYYY-MM-DD"&time="HH:MM"`,
 * URL-encoded. `minutes` count from midnight of `date`; a departure after midnight moves to the
 * next day.
 */
export function sbbLink(
  from: TravelStop,
  to: TravelStop,
  date: string,
  minutes: number,
  language: "de" | "en",
): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + Math.floor(minutes / 1440));
  const stops = [from, to].map((stop) => ({ value: stop.id, type: "ID", label: stop.name }));
  const params = [
    `stops=${encodeURIComponent(JSON.stringify(stops))}`,
    `date=${encodeURIComponent(`"${day.toISOString().slice(0, 10)}"`)}`,
    `time=${encodeURIComponent(`"${clockTime(minutes)}"`)}`,
  ];
  return `https://www.sbb.ch/${language}?${params.join("&")}`;
}
