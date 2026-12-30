import type { LonLat } from "./geo";

/**
 * Sunrise and sunset in Swiss time, from the equations of NOAA's solar calculator (within a
 * minute of an ephemeris in 2026 to 2029). Calculated, not forecast, so they cover any date.
 * They are those of a flat horizon: behind mountains the sun comes later and goes earlier.
 */

const RAD = Math.PI / 180;
/** The sun's center 0.833° below the horizon: refraction and the sun's radius. */
const ZENITH = 90.833 * RAD;

/** What is the same everywhere on a date. */
interface SunDay {
  /** Minutes Swiss time is ahead of UTC from 01:00 UTC on: 60, or 120 in summer time. */
  offset: number;
  /** Minutes the sun is ahead of the clock. */
  equationOfTime: number;
  /** The sun's angle above the equator, in radians. */
  declination: number;
}

function zurichOffset(noon: Date): number {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", hour: "2-digit", hourCycle: "h23" }).format(noon),
  );
  return (hour - 12) * 60;
}

function calculateDay(date: string): SunDay {
  const noon = new Date(`${date}T12:00:00Z`);
  // Julian centuries since 2000.
  const t = (noon.getTime() - Date.UTC(2000, 0, 1, 12)) / 86_400_000 / 36_525;
  const meanLongitude = (280.46646 + 36_000.76983 * t) * RAD;
  const meanAnomaly = (357.52911 + 35_999.05029 * t) * RAD;
  const eccentricity = 0.016708634 - 0.000042037 * t;
  const node = (125.04 - 1934.136 * t) * RAD;
  const center =
    (1.914602 - 0.004817 * t) * Math.sin(meanAnomaly) +
    0.019993 * Math.sin(2 * meanAnomaly) +
    0.000289 * Math.sin(3 * meanAnomaly);
  const longitude = meanLongitude + (center - 0.00569 - 0.00478 * Math.sin(node)) * RAD;
  const obliquity = (23.439291 - 0.0130042 * t + 0.00256 * Math.cos(node)) * RAD;
  const y = Math.tan(obliquity / 2) ** 2;
  const equationOfTime =
    (4 / RAD) *
    (y * Math.sin(2 * meanLongitude) -
      2 * eccentricity * Math.sin(meanAnomaly) +
      4 * eccentricity * y * Math.sin(meanAnomaly) * Math.cos(2 * meanLongitude) -
      0.5 * y ** 2 * Math.sin(4 * meanLongitude) -
      1.25 * eccentricity ** 2 * Math.sin(2 * meanAnomaly));
  return {
    offset: zurichOffset(noon),
    equationOfTime,
    declination: Math.asin(Math.sin(obliquity) * Math.sin(longitude)),
  };
}

/** By date: only days people look at are asked for, so it stays small. */
const days = new Map<string, SunDay>();

/**
 * Worked out once per date: a search asks for every pair of stops of every tour, and creating a
 * time zone's formatter each time took most of a search's time.
 */
function sunDay(date: string): SunDay {
  const day = days.get(date) ?? calculateDay(date);
  days.set(date, day);
  return day;
}

/** When the sun is at the horizon, before (-1) or after (1) noon, in minutes after midnight Swiss time. */
function horizonMinutes(date: string, { lon, lat }: LonLat, side: -1 | 1): number {
  const { offset, equationOfTime, declination } = sunDay(date);
  const latitude = lat * RAD;
  const hourAngle = Math.acos(
    Math.cos(ZENITH) / (Math.cos(latitude) * Math.cos(declination)) - Math.tan(latitude) * Math.tan(declination),
  );
  return Math.round(720 - 4 * (lon - (side * hourAngle) / RAD) - equationOfTime + offset);
}

/** Sunrise on `date` (YYYY-MM-DD) at `position`, in minutes after midnight Swiss time. */
export const sunriseMinutes = (date: string, position: LonLat): number => horizonMinutes(date, position, -1);

/** Sunset, likewise. */
export const sunsetMinutes = (date: string, position: LonLat): number => horizonMinutes(date, position, 1);
