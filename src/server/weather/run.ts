import "server-only";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { ACTIVITIES } from "@/lib/tour-search";
import { packPointDay, pointDays, windowKey } from "@/lib/weather/day";
import { weatherPlaces, type WeatherPlace } from "@/lib/weather/points";
import type { WithDb } from "@/server/db/client";
import { BATCH, type OpenMeteoClient } from "@/server/sources/open-meteo/client";
import { saveWeatherDays, weatherNodes, type WeatherDayRecord } from "./store";

/**
 * The weather run (see docs/ARCHITECTURE.md, "Weather"), twice a day: the forecast at every
 * place a tour starts, ends or passes a summit, pass or hut, aggregated per day over each activity's
 * window, stored under a new version.
 */

export interface WeatherOptions {
  withDb: WithDb;
  client: OpenMeteoClient;
  /** Today in Switzerland, YYYY-MM-DD: earlier days aren't stored. */
  today: string;
  /**
   * Stop before fetching if a run would ask for more places than this: Open-Meteo's free tier
   * allows 10,000 points a day and the run is scheduled twice.
   */
  maxPlaces: number;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface WeatherResult {
  version: number;
  nodes: number;
  places: number;
  requests: number;
  firstDate: string;
  lastDate: string;
}

export async function runWeather({
  withDb,
  client,
  today,
  maxPlaces,
  now = () => new Date(),
  log = () => {},
}: WeatherOptions): Promise<WeatherResult> {
  // Only the tour types the search offers, to stay within Open-Meteo's free tier; the others
  // follow by season (docs/ROADMAP.md, "Summer and climbing tours").
  const nodes = await withDb((db) => weatherNodes(db, ACTIVITIES));
  const places = weatherPlaces(nodes);
  log(`${nodes.length} weather points, ${places.length} places to ask`);
  if (places.length > maxPlaces) {
    throw new Error(`${places.length} places is more than the ${maxPlaces} a run may ask for; nothing fetched.`);
  }

  const windows = new Map(
    Object.values(ACTIVITY_PROFILES).map((profile) => [windowKey(profile.weather), profile.weather]),
  );
  /** date → window → node id → the day in its stored form. */
  const days = new Map<string, Map<string, Record<string, (number | null)[]>>>();
  const batches = [true, false].flatMap((withElevation) => {
    const group = places.filter((place) => (place.point.elevationM !== null) === withElevation);
    const out: WeatherPlace[][] = [];
    for (let i = 0; i < group.length; i += BATCH) {
      out.push(group.slice(i, i + BATCH));
    }
    return out;
  });

  for (const [b, batch] of batches.entries()) {
    const forecasts = await client.forecast(batch.map((place) => place.point));
    batch.forEach((place, i) => {
      const hours = forecasts[i];
      if (!hours) {
        return;
      }
      for (const [key, window] of windows) {
        for (const [date, day] of pointDays(hours, window)) {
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
    if ((b + 1) % 10 === 0) {
      log(`Fetched ${b + 1} of ${batches.length} requests`);
    }
  }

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
  const version = await withDb((db) => saveWeatherDays(db, records, { firstDate, lastDate }, now()));
  return { version, nodes: nodes.length, places: places.length, requests: batches.length, firstDate, lastDate };
}
