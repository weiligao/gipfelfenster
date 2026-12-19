/**
 * One point's weather on one day, from its hourly forecast: per half of the activity's
 * window (morning, afternoon) the most severe weather, the wettest hour's precipitation, the
 * strongest gust and the lowest wind chill; and the snow depth and the fresh snow of the 24 hours before
 * the window starts. A day the forecast doesn't cover fully has no values.
 */
import type { ActivityProfile } from "../activities";

/** One place's hourly forecast, consecutive hours; `time` is "YYYY-MM-DDTHH:00" Swiss time. */
export interface PointHours {
  time: string[];
  /** Wind chill, °C. */
  apparent_temperature: (number | null)[];
  /** In the hour before, mm. */
  precipitation: (number | null)[];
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
}

export interface PointDay {
  halves: [Half, Half];
  /** At the start of the window; null where the model has none. */
  snowDepthCm: number | null;
  /** Snowfall in the 24 hours before the window starts. */
  freshSnowCm: number | null;
  /** Precipitation in the 24 hours before the window starts, mm: whether rock is still wet. */
  rainBeforeMm: number | null;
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
 * The fresh snow is the snowfall of this many hours, and wet rock the precipitation. MeteoSwiss keeps its forecast files for
 * 24 hours, so a run in the evening still reaches back from midnight on, and with it the 24
 * hours before tomorrow's earliest window (04:00); 48 hours would need a history of our own.
 */
const BEFORE_HOURS = 24;

/** The sum of the 24 hours before `start`, or null if the forecast doesn't reach back that far. */
function sumBefore(series: readonly (number | null)[], start: number): number | null {
  if (start < BEFORE_HOURS) {
    return null;
  }
  let sum = 0;
  for (let i = start - BEFORE_HOURS; i < start; i++) {
    const value = series[i] ?? null;
    if (value === null) {
      return null;
    }
    sum += value;
  }
  return sum;
}

/** The point's days, by date (YYYY-MM-DD), each with the window's values or null. */
export function pointDays(hours: PointHours, window: WeatherWindow): Map<string, PointDay | null> {
  const index = new Map(hours.time.map((time, i) => [time, i]));
  const at = (date: string, hour: number) => index.get(`${date}T${String(hour).padStart(2, "0")}:00`);
  const dates = [...new Set(hours.time.map((time) => time.slice(0, 10)))];
  const days = new Map<string, PointDay | null>();

  for (const date of dates) {
    const half = (from: number, to: number): Half | null => {
      const result: Half = { code: 0, rainMmH: 0, gustKmh: 0, windChillC: Infinity };
      for (let hour = from; hour < to; hour++) {
        const i = at(date, hour);
        const code = i === undefined ? null : (hours.weather_code[i] ?? null);
        const precipitation = i === undefined ? null : (hours.precipitation[i] ?? null);
        const gust = i === undefined ? null : (hours.wind_gusts_10m[i] ?? null);
        const chill = i === undefined ? null : (hours.apparent_temperature[i] ?? null);
        if (code === null || precipitation === null || gust === null || chill === null) {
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
      }
      return {
        code: result.code,
        rainMmH: round1(result.rainMmH),
        gustKmh: Math.round(result.gustKmh),
        windChillC: Math.round(result.windChillC),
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
    const rain = start === undefined ? null : sumBefore(hours.precipitation, start);
    days.set(date, {
      halves: [morning, afternoon],
      snowDepthCm: depth === null ? null : Math.round(depth * 100),
      freshSnowCm: fresh === null ? null : Math.round(fresh),
      rainBeforeMm: rain === null ? null : round1(rain),
    });
  }
  return days;
}

/**
 * The stored form of a point's day: eleven numbers, [code, precipitation × 10, gust, wind
 * chill] for each half, then snow depth, fresh snow and the precipitation before × 10 (null
 * where unknown). About 45 bytes as JSON. Rows stored before the eleventh number have none:
 * read as unknown.
 */
export function packPointDay(day: PointDay): (number | null)[] {
  return [
    ...day.halves.flatMap((half) => [half.code, Math.round(half.rainMmH * 10), half.gustKmh, half.windChillC]),
    day.snowDepthCm,
    day.freshSnowCm,
    day.rainBeforeMm === null ? null : Math.round(day.rainBeforeMm * 10),
  ];
}

export function unpackPointDay(packed: readonly (number | null)[]): PointDay {
  const half = (i: number): Half => ({
    code: packed[i] ?? 0,
    rainMmH: (packed[i + 1] ?? 0) / 10,
    gustKmh: packed[i + 2] ?? 0,
    windChillC: packed[i + 3] ?? 0,
  });
  const rainBefore = packed[10] ?? null;
  return {
    halves: [half(0), half(4)],
    snowDepthCm: packed[8] ?? null,
    freshSnowCm: packed[9] ?? null,
    rainBeforeMm: rainBefore === null ? null : rainBefore / 10,
  };
}
