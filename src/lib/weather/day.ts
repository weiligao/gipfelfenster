/**
 * One point's weather on one day, from its hourly forecast: per half of the activity's
 * window (morning, afternoon) the most severe weather, the wettest hour's precipitation, the
 * strongest gust, the lowest wind chill, the warmest hour and the highest lightning potential;
 * the snow depth, the fresh snow
 * of the 24 hours before the window starts, and the rain of those 24 hours and of the 24 before
 * them; the coldest hour of the night before the window, and the warmest hour of each of the
 * three 24 hours before it. A day the forecast doesn't cover fully has no values.
 */
import type { ActivityProfile } from "../activities";

/**
 * From this lightning potential index (J/kg) a thunderstorm is likely; above 0 it is possible
 * (at 0 the model sees no charge separation). Not yet calibrated: verification studies of COSMO
 * used 0 to 50 J/kg, one of them 1; check against summer days.
 */
export const THUNDERSTORM_LPI = 1;

/** One place's hourly forecast, consecutive hours; `time` is "YYYY-MM-DDTHH:00" Swiss time. */
export interface PointHours {
  time: string[];
  /** Air temperature at the point's elevation, °C. */
  temperature: (number | null)[];
  /** Wind chill (the wind chill index), °C. */
  wind_chill: (number | null)[];
  /** Lightning potential index, J/kg; null in forecasts without it. */
  lightning_potential: (number | null)[];
  /** In the hour before, mm. */
  precipitation: (number | null)[];
  /** Of it, what fell as rain (not snow), mm. */
  rain: (number | null)[];
  /** In the hour before, cm. */
  snowfall: (number | null)[];
  /** The strongest gust of the hour before, km/h. */
  wind_gusts_10m: (number | null)[];
  /** Meters. */
  snow_depth: (number | null)[];
  /** WMO weather code (see `severity`). */
  weather_code: (number | null)[];
}

export type WeatherWindow = ActivityProfile["weather"];

/** "8-12-16": how a window is stored. */
export function windowKey(window: WeatherWindow): string {
  return `${window.from}-${window.split}-${window.to}`;
}

interface Half {
  /** WMO weather code, the most severe of the half (see `severity`). */
  code: number;
  /** Precipitation in the wettest hour, mm. */
  rainMmH: number;
  gustKmh: number;
  windChillC: number;
  /** The warmest hour, °C; null in rows stored before it. */
  maxTempC: number | null;
  /** The highest lightning potential index, J/kg; null in rows stored before it. */
  maxLpi: number | null;
}

export interface PointDay {
  halves: [Half, Half];
  /** At the start of the window; null where the model has none. */
  snowDepthCm: number | null;
  /** Snowfall in the 24 hours before the window starts. */
  freshSnowCm: number | null;
  /** Rain (not snow) in the 24 hours before the window starts, mm: whether the ground is still wet. */
  rainBeforeMm: number | null;
  /** Rain in the 24 hours before those, mm. */
  rainEarlierMm: number | null;
  /** The coldest hour from midnight to the window's start, °C: whether snow and ice refroze. */
  nightMinC: number | null;
  /** The warmest hour of the 24 hours before the window starts, °C. */
  warmestBeforeC: number | null;
  /** …of the 24 hours before those. */
  warmestEarlierC: number | null;
  /** …and of the 24 hours before those: with the two above, 72 hours (a cold spell). */
  warmestEarliestC: number | null;
}

/**
 * A waypoint's MeteoSwiss local forecast page: `place` for `forecastPageUrl`, and the
 * locality it is for, or null when the page is the waypoint's own (a summit, pass or hut
 * MeteoSwiss knows by name).
 */
export interface ForecastPage {
  place: string;
  locality: string | null;
}

/** A point of a tour (access point, summit, pass or hut) with its forecast that day. */
export interface WeatherPointDay {
  kind: "access-point" | "summit" | "pass" | "hut" | "crag" | "waterfall";
  name: string;
  elevationM: number | null;
  forecastPage: ForecastPage | null;
  day: PointDay;
}

/**
 * How severe a WMO weather code is, for picking a half's icon: thunderstorm, then
 * precipitation (drizzle, rain, snow, showers), then fog, then cloud, then clear.
 */
export function severity(code: number): number {
  if (code >= 95) {
    return 5;
  }
  if (code >= 51) {
    return 4;
  }
  if (code === 45 || code === 48) {
    return 3;
  }
  if (code === 3) {
    return 2;
  }
  return code === 0 ? 0 : 1;
}

const round1 = (value: number) => Math.round(value * 10) / 10;
/**
 * A lightning potential in 0.1 J/kg steps, rounded down so that it doesn't reach the likely
 * thunderstorm's 1 J/kg before the weather code does, and at least 0.1 where there is any.
 */
const lpiStep = (value: number) => (value > 0 ? Math.max(0.1, Math.floor(value * 10) / 10) : 0);

/**
 * The fresh snow is the snowfall of this many hours, and the rain before. MeteoSwiss keeps its
 * forecast files for 24 hours, so a run reaches back to midnight, and with it the 24 hours
 * before tomorrow's earliest window (04:00). What it doesn't reach the weather run takes from
 * the run before (src/server/weather/run.ts).
 */
const BEFORE_HOURS = 24;

/** The hours from `from` to `end`, or null if the forecast doesn't reach back that far or lacks one. */
function hoursBetween(series: readonly (number | null)[], from: number, end: number): number[] | null {
  if (from < 0) {
    return null;
  }
  const values: number[] = [];
  for (let i = from; i < end; i++) {
    const value = series[i] ?? null;
    if (value === null) {
      return null;
    }
    values.push(value);
  }
  return values;
}

/** The sum of the 24 hours before `end`, or null if unknown. */
function sumBefore(series: readonly (number | null)[], end: number): number | null {
  return hoursBetween(series, end - BEFORE_HOURS, end)?.reduce((sum, value) => sum + value, 0) ?? null;
}

/** The warmest of the 24 hours before `end`, rounded to 1 °C, or null if unknown. */
function warmestBefore(series: readonly (number | null)[], end: number): number | null {
  const values = hoursBetween(series, end - BEFORE_HOURS, end);
  return values === null ? null : Math.round(Math.max(...values));
}

/** The point's days, by date (YYYY-MM-DD), each with the window's values or null. */
export function pointDays(hours: PointHours, window: WeatherWindow): Map<string, PointDay | null> {
  const index = new Map(hours.time.map((time, i) => [time, i]));
  const at = (date: string, hour: number) => index.get(`${date}T${String(hour).padStart(2, "0")}:00`);
  const dates = [...new Set(hours.time.map((time) => time.slice(0, 10)))];
  const days = new Map<string, PointDay | null>();

  for (const date of dates) {
    const half = (from: number, to: number): Half | null => {
      const result = { code: 0, rainMmH: 0, gustKmh: 0, windChillC: Infinity, maxTempC: -Infinity };
      // Unknown if any hour lacks it: the weather code still tells a likely thunderstorm.
      let maxLpi: number | null = 0;
      for (let hour = from; hour < to; hour++) {
        const i = at(date, hour);
        const code = i === undefined ? null : (hours.weather_code[i] ?? null);
        const precipitation = i === undefined ? null : (hours.precipitation[i] ?? null);
        const gust = i === undefined ? null : (hours.wind_gusts_10m[i] ?? null);
        const chill = i === undefined ? null : (hours.wind_chill[i] ?? null);
        const lpi = i === undefined ? null : (hours.lightning_potential[i] ?? null);
        const temperature = i === undefined ? null : (hours.temperature[i] ?? null);
        if (code === null || precipitation === null || gust === null || chill === null || temperature === null) {
          return null;
        }
        if (
          severity(code) > severity(result.code) ||
          (severity(code) === severity(result.code) && code > result.code)
        ) {
          result.code = code;
        }
        result.rainMmH = Math.max(result.rainMmH, precipitation);
        result.gustKmh = Math.max(result.gustKmh, gust);
        result.windChillC = Math.min(result.windChillC, chill);
        result.maxTempC = Math.max(result.maxTempC, temperature);
        maxLpi = lpi === null || maxLpi === null ? null : Math.max(maxLpi, lpi);
      }
      return {
        code: result.code,
        rainMmH: round1(result.rainMmH),
        gustKmh: Math.round(result.gustKmh),
        windChillC: Math.round(result.windChillC),
        maxTempC: Math.round(result.maxTempC),
        maxLpi: maxLpi === null ? null : lpiStep(maxLpi),
      };
    };
    const morning = half(window.from, window.split);
    const afternoon = half(window.split, window.to);
    if (morning === null || afternoon === null) {
      days.set(date, null);
      continue;
    }
    const start = at(date, window.from);
    const depth = start === undefined ? null : (hours.snow_depth[start] ?? null);
    const fresh = start === undefined ? null : sumBefore(hours.snowfall, start);
    const rain = start === undefined ? null : sumBefore(hours.rain, start);
    const earlier = start === undefined ? null : sumBefore(hours.rain, start - BEFORE_HOURS);
    const midnight = at(date, 0);
    const night =
      start === undefined || midnight === undefined || start === midnight
        ? null
        : hoursBetween(hours.temperature, midnight, start);
    days.set(date, {
      halves: [morning, afternoon],
      snowDepthCm: depth === null ? null : Math.round(depth * 100),
      freshSnowCm: fresh === null ? null : Math.round(fresh),
      rainBeforeMm: rain === null ? null : round1(rain),
      rainEarlierMm: earlier === null ? null : round1(earlier),
      nightMinC: night === null ? null : Math.round(Math.min(...night)),
      warmestBeforeC: start === undefined ? null : warmestBefore(hours.temperature, start),
      warmestEarlierC: start === undefined ? null : warmestBefore(hours.temperature, start - BEFORE_HOURS),
      warmestEarliestC: start === undefined ? null : warmestBefore(hours.temperature, start - 2 * BEFORE_HOURS),
    });
  }
  return days;
}

const scaled = (value: number | null, factor: number) => (value === null ? null : Math.round(value * factor));
const unscaled = (value: number | null | undefined, factor: number) =>
  value === null || value === undefined ? null : value / factor;

/**
 * The stored form of a point's day: twenty-two numbers, [code, precipitation × 10, gust, wind
 * chill] for each half, then snow depth, fresh snow, the rain before × 10, two unused slots
 * (once each half's average precipitation, always null now), the rain earlier × 10, each
 * half's warmest hour, each half's highest lightning potential × 10, the night's coldest hour
 * and the warmest of the 24, 48 and 72 hours before (null where unknown). About 80 bytes as
 * JSON. Rows stored before the later numbers have none: read as unknown.
 */
export function packPointDay(day: PointDay): (number | null)[] {
  return [
    ...day.halves.flatMap((half) => [half.code, Math.round(half.rainMmH * 10), half.gustKmh, half.windChillC]),
    day.snowDepthCm,
    day.freshSnowCm,
    scaled(day.rainBeforeMm, 10),
    null,
    null,
    scaled(day.rainEarlierMm, 10),
    ...day.halves.map((half) => half.maxTempC),
    ...day.halves.map((half) => scaled(half.maxLpi, 10)),
    day.nightMinC,
    day.warmestBeforeC,
    day.warmestEarlierC,
    day.warmestEarliestC,
  ];
}

export function unpackPointDay(packed: readonly (number | null)[]): PointDay {
  const half = (i: number, warmest: number, lightning: number): Half => ({
    code: packed[i] ?? 0,
    rainMmH: (packed[i + 1] ?? 0) / 10,
    gustKmh: packed[i + 2] ?? 0,
    windChillC: packed[i + 3] ?? 0,
    maxTempC: packed[warmest] ?? null,
    maxLpi: unscaled(packed[lightning], 10),
  });
  return {
    halves: [half(0, 14, 16), half(4, 15, 17)],
    snowDepthCm: packed[8] ?? null,
    freshSnowCm: packed[9] ?? null,
    rainBeforeMm: unscaled(packed[10], 10),
    rainEarlierMm: unscaled(packed[13], 10),
    nightMinC: packed[18] ?? null,
    warmestBeforeC: packed[19] ?? null,
    warmestEarlierC: packed[20] ?? null,
    warmestEarliestC: packed[21] ?? null,
  };
}

/**
 * A day with what the forecast no longer reaches back to: from `previous`, the same day as the
 * run before stored it, and from `dayBefore`, the day before as this run has it, whose 24 hours
 * before end where this day's earlier 24 start (same window). So each day gets its values while
 * it is tomorrow, and keeps them, run after run, when it is today.
 */
export function withEarlierDays(day: PointDay, previous: PointDay | null, dayBefore: PointDay | null): PointDay {
  return {
    ...day,
    freshSnowCm: day.freshSnowCm ?? previous?.freshSnowCm ?? null,
    rainBeforeMm: day.rainBeforeMm ?? previous?.rainBeforeMm ?? null,
    rainEarlierMm: day.rainEarlierMm ?? dayBefore?.rainBeforeMm ?? previous?.rainEarlierMm ?? null,
    nightMinC: day.nightMinC ?? previous?.nightMinC ?? null,
    warmestBeforeC: day.warmestBeforeC ?? previous?.warmestBeforeC ?? null,
    warmestEarlierC: day.warmestEarlierC ?? dayBefore?.warmestBeforeC ?? previous?.warmestEarlierC ?? null,
    warmestEarliestC: day.warmestEarliestC ?? dayBefore?.warmestEarlierC ?? previous?.warmestEarliestC ?? null,
  };
}

/** The warmest hour of the 72 hours before the window, or null where any of the three days is unknown. */
export function warmest72(day: PointDay): number | null {
  const { warmestBeforeC, warmestEarlierC, warmestEarliestC } = day;
  if (warmestBeforeC === null || warmestEarlierC === null || warmestEarliestC === null) {
    return null;
  }
  return Math.max(warmestBeforeC, warmestEarlierC, warmestEarliestC);
}
