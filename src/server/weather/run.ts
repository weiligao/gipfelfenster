import "server-only";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import {
  packPointDay,
  pointDays,
  unpackPointDay,
  windowKey,
  withEarlierDays,
  type PointDay,
  type PointHours,
} from "@/lib/weather/day";
import { weatherPlaces, type ForecastPoint } from "@/lib/weather/points";
import { MAP_LAYERS, WEATHER_LAYERS, partsOf, type ClassMap } from "@/lib/weather/maps";
import type { WithDb } from "@/server/db/client";
import { classPng } from "./png";
import {
  loadWeatherDay,
  loadWeatherMap,
  saveWeatherDays,
  waypointNodes,
  weatherMeta,
  type WeatherDayRecord,
  type WeatherMapRecord,
} from "./store";

/**
 * The weather run (see docs/ARCHITECTURE.md, "Weather"), four times a day: the forecast at every
 * place a tour of any type starts, ends or passes a summit, pass, hut, crag or waterfall,
 * aggregated per day over each activity's window, stored under a new version.
 */

export interface WeatherOptions {
  withDb: WithDb;
  /** Each point's hours, in the same order, and the maps. */
  forecast: (points: readonly ForecastPoint[]) => Promise<{ points: PointHours[]; maps: ClassMap[] }>;
  /** Today in Switzerland, YYYY-MM-DD: earlier days aren't stored. */
  today: string;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface WeatherResult {
  version: number;
  nodes: number;
  places: number;
  firstDate: string;
  lastDate: string;
  /** How many maps were stored, and their size together. */
  maps: { count: number; bytes: number };
}

export async function runWeather({
  withDb,
  forecast,
  today,
  now = () => new Date(),
  log = () => {},
}: WeatherOptions): Promise<WeatherResult> {
  const nodes = await withDb(waypointNodes);
  const places = weatherPlaces(nodes);
  log(`${nodes.length} weather points, ${places.length} places`);

  const windows = new Map(
    Object.values(ACTIVITY_PROFILES).map((profile) => [windowKey(profile.weather), profile.weather]),
  );
  /** date → window → node id → the day in its stored form. */
  const days = new Map<string, Map<string, Record<string, (number | null)[]>>>();
  // Today as the run before stored it: the forecast no longer reaches the rain before today's
  // window, the run before still did (see `withEarlierDays`).
  const live = await withDb(weatherMeta);
  const before = new Map<string, Record<string, (number | null)[]>>();
  for (const key of windows.keys()) {
    const data = live ? await withDb((db) => loadWeatherDay(db, live.version, today, key)) : null;
    if (data) {
      before.set(key, data);
    }
  }
  const { points: forecasts, maps: drawn } = await forecast(places.map((place) => place.point));
  if (forecasts.length !== places.length) {
    throw new Error(`The forecast has ${forecasts.length} places for ${places.length}`);
  }
  places.forEach((place, i) => {
    const hours = forecasts[i];
    if (!hours) {
      return;
    }
    for (const [key, window] of windows) {
      const stored = before.get(key);
      const previousId = stored && place.nodeIds.find((id) => stored[id] !== undefined);
      const previous = stored && previousId !== undefined ? unpackPointDay(stored[previousId] ?? []) : null;
      let dayBefore: PointDay | null = null;
      // pointDays gives the dates in order, one after the other.
      for (const [date, computed] of pointDays(hours, window)) {
        const day: PointDay | null = computed && withEarlierDays(computed, date === today ? previous : null, dayBefore);
        dayBefore = day;
        if (day === null || date < today) {
          continue;
        }
        const byWindow = days.get(date) ?? new Map<string, Record<string, (number | null)[]>>();
        days.set(date, byWindow);
        const byNode = byWindow.get(key) ?? {};
        byWindow.set(key, byNode);
        const packed = packPointDay(day);
        for (const id of place.nodeIds) {
          byNode[id] = packed;
        }
      }
    }
  });

  // Only the days every activity's window covers: an earlier window reaches further into the
  // forecast's last day, and a search shouldn't count on a day another activity lacks.
  const dates = [...days.keys()].filter((date) => days.get(date)?.size === windows.size).sort();
  const [firstDate] = dates;
  const lastDate = dates.at(-1);
  if (!firstDate || !lastDate) {
    throw new Error("The forecast covers no day from today on");
  }
  const records: WeatherDayRecord[] = [...days]
    .filter(([day]) => day <= lastDate)
    .flatMap(([day, byWindow]) => [...byWindow].map(([window, data]) => ({ day, window, data })));
  const maps = drawn
    .filter(({ day }) => day >= firstDate && day <= lastDate)
    .map(({ classes, ...place }): WeatherMapRecord => ({
      ...place,
      data: classPng(classes, MAP_LAYERS[place.layer].colors),
    }));
  // Today's fresh snow fell before the forecast's first hour: as the run before drew it, like the points' values above.
  for (const layer of WEATHER_LAYERS.filter((id) => partsOf(id).includes("day"))) {
    const place = { day: today, part: "day" as const, layer };
    if (live && !maps.some((map) => map.day === today && map.layer === layer)) {
      const data = await withDb((db) => loadWeatherMap(db, live.version, place));
      if (data) {
        maps.push({ ...place, data });
      }
    }
  }
  const version = await withDb((db) => saveWeatherDays(db, { days: records, maps }, { firstDate, lastDate }, now()));
  const bytes = maps.reduce((sum, { data }) => sum + data.length, 0);
  return {
    version,
    nodes: nodes.length,
    places: places.length,
    firstDate,
    lastDate,
    maps: { count: maps.length, bytes },
  };
}
