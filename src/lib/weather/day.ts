/**
 * One point's weather on one day, from its hourly forecast: per half of the activity's
 * window (morning, afternoon) the most severe weather, the wettest hour's precipitation, the
 * strongest gust, the lowest wind chill, the warmest hour and the highest lightning potential;
 * the snow depth, the fresh snow
 * of the 24 hours before the window starts, and the rain of those 24 hours and of the 24 before
 * them; and how many 24 hours in a row before the window stayed below freezing (ice days). A
 * day the forecast doesn't cover fully has no values.
 */
import type { ActivityProfile } from "../activities";
import type { PointKind } from "../tours/waypoint-kinds";

/**
 * From this lightning potential index (J/kg) a thunderstorm is likely; above 0 it is possible
 * (at 0 the model sees no charge separation). Not yet calibrated: verification studies of COSMO
 * used 0 to 50 J/kg, one of them 1; check against summer days.
 */
export const THUNDERSTORM_LPI = 1;
/**
 * The lightning potential is the highest within this distance of the point, as the extractor
 * reads it (`LIGHTNING_RADIUS_KM` in pipelines/weather/extract/extract.py, kept the same).
 */
export const LIGHTNING_RADIUS_KM = 5;

/** One place's hourly forecast, consecutive hours; `time` is "YYYY-MM-DDTHH:00" Swiss time. */
export interface PointHours {
  time: string[];
  /** Air temperature at the point's elevation, °C. */
  temperature: (number | null)[];
  /** Wind chill (the wind chill index), °C. */
  wind_chill: (number | null)[];
  /** Lightning potential index, the highest within LIGHTNING_RADIUS_KM, J/kg; null in forecasts without it. */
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
  /** The ice days in a row before the window (see `IceDays`). */
  iceDays: IceDays | null;
}

/** Ice days are counted up to this many: a week of frost builds an icefall. */
export const MAX_ICE_DAYS = 7;

/**
 * How many of the 24 hours before the window, counted back 24 hours at a time, stayed below
 * 0 °C in every hour (an "Eistag" as MeteoSwiss counts it, here from the window's start), up
 * to `MAX_ICE_DAYS`. `complete` is false where the count stops at a day not known: then there
 * were at least `count`.
 */
export interface IceDays {
  count: number;
  complete: boolean;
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
  kind: "access-point" | PointKind;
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
export const lpiStep = (value: number) => (value > 0 ? Math.max(0.1, Math.floor(value * 10) / 10) : 0);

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

/**
 * The 24 hours before `end` on their own: no ice day, or one whose days before aren't counted
 * yet (`withEarlierDays` chains them); null if unknown.
 */
function iceDayBefore(temperature: readonly (number | null)[], end: number): IceDays | null {
  const values = hoursBetween(temperature, end - BEFORE_HOURS, end);
  if (values === null) {
    return null;
  }
  return Math.max(...values) < 0 ? { count: 1, complete: false } : { count: 0, complete: true };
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
    days.set(date, {
      halves: [morning, afternoon],
      snowDepthCm: depth === null ? null : Math.round(depth * 100),
      freshSnowCm: fresh === null ? null : Math.round(fresh),
      rainBeforeMm: rain === null ? null : round1(rain),
      rainEarlierMm: earlier === null ? null : round1(earlier),
      iceDays: start === undefined ? null : iceDayBefore(hours.temperature, start),
    });
  }
  return days;
}

const scaled = (value: number | null, factor: number) => (value === null ? null : Math.round(value * factor));
const unscaled = (value: number | null | undefined, factor: number) =>
  value === null || value === undefined ? null : value / factor;

/**
 * The stored form of a point's day: twenty numbers, [code, precipitation × 10, gust, wind
 * chill] for each half, then snow depth, fresh snow, the rain before × 10, two unused slots
 * (once each half's average precipitation, always null now), the rain earlier × 10, each
 * half's warmest hour, each half's highest lightning potential × 10, and the ice days in a row
 * with 1 where that count is complete, 0 where not (null where unknown). About 75 bytes as JSON. Rows stored before the later numbers have none: read as unknown.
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
    day.iceDays?.count ?? null,
    day.iceDays === null ? null : Number(day.iceDays.complete),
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
    iceDays: typeof packed[18] === "number" ? { count: packed[18], complete: packed[19] === 1 } : null,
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
    iceDays: iceDaysAfter(day.iceDays, previous, dayBefore),
  };
}

/** A day's ice days, counted on from the day before's; today's from the run before. */
function iceDaysAfter(own: IceDays | null, previous: PointDay | null, dayBefore: PointDay | null): IceDays | null {
  if (own === null) {
    return previous?.iceDays ?? null;
  }
  const before = dayBefore?.iceDays ?? null;
  if (own.count === 0 || before === null) {
    return own;
  }
  const count = Math.min(MAX_ICE_DAYS, before.count + 1);
  return { count, complete: before.complete || count === MAX_ICE_DAYS };
}
