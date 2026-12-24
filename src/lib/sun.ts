import type { LonLat } from "./geo";

/**
 * Sunset in Swiss time, from NOAA's approximate solar equations (accurate to a minute or
 * two, enough to decide which trains still run in daylight). Calculated, not forecast,
 * so it covers any date.
 */

const RAD = Math.PI / 180;
/** The sun's center 0.833° below the horizon: refraction and the sun's radius. */
const ZENITH = 90.833 * RAD;

function dayOfYear(date: string): number {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86_400_000 + 1;
}

/** `zurichOffset` by date: only days with travel times are asked for, so it stays small. */
const offsets = new Map<string, number>();

/**
 * Minutes Swiss time is ahead of UTC on `date`'s afternoon: 60, or 120 in summer time. Worked
 * out once per date: a search asks for every pair of stops of every tour, and creating a time
 * zone's formatter each time took most of a search's time.
 */
function zurichOffset(date: string): number {
  const known = offsets.get(date);
  if (known !== undefined) {
    return known;
  }
  const noon = new Date(`${date}T12:00:00Z`);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", hour: "2-digit", hourCycle: "h23" }).format(noon),
  );
  const offset = (hour - 12) * 60;
  offsets.set(date, offset);
  return offset;
}

/** Sunset on `date` (YYYY-MM-DD) at `position`, in minutes after midnight Swiss time. */
export function sunsetMinutes(date: string, position: LonLat): number {
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear(date) - 1);
  const equationOfTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const declination =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const latitude = position.lat * RAD;
  const hourAngle = Math.acos(
    Math.cos(ZENITH) / (Math.cos(latitude) * Math.cos(declination)) - Math.tan(latitude) * Math.tan(declination),
  );
  const utc = 720 - 4 * (position.lon - hourAngle / RAD) - equationOfTime;
  return Math.round(utc + zurichOffset(date));
}
