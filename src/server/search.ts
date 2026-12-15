import "server-only";
import { unstable_cache } from "next/cache";
import type { TourActivity } from "@/lib/tours/tour";
import { filterTours, summarizeTour, type Tour } from "@/lib/tours/filter";
import { PACK_FORMAT, packTours, unpackTours } from "@/lib/tours/pack";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { ACTIVITIES, nextDay, type TourSearch } from "@/lib/tour-search";
import { decodeTravelRow } from "@/lib/travel/rows";
import type { TravelStop } from "@/lib/travel/stop";
import type { TravelDay } from "@/lib/travel/tour-day";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { unpackPointDay, windowKey } from "@/lib/weather/day";
import type { WeatherDay } from "@/lib/weather/tour";
import { toursVersion, loadTours } from "@/server/tours/load";
import { appDb } from "@/server/db/client";
import { createMemo } from "@/server/memo";
import { loadTravelDay, travelMeta, type TravelMeta } from "@/server/travel/store";
import { loadWeatherDay, weatherMeta } from "@/server/weather/store";

/**
 * The search behind the home page, with three layers so a search usually reads nothing:
 * 1. this instance's memory (`createMemo`): a warm instance answers from here;
 * 2. Next's data cache, shared by all instances and kept across deployments: read when an
 *    instance starts cold or a version changes. Billed per 8 KB read, so entries are compact;
 * 3. the database: read once per Camptocamp import and activity, once per nightly travel
 *    version, origin and date, and once per weather version, date and window (Neon's free plan allows 5 GB of transfer a month).
 * The versions are rechecked in memory every minute and in the data cache every 5 minutes.
 */

const VERSIONS_IN_MEMORY_MS = 60_000;

const cachedVersions = unstable_cache(
  async () => ({
    tours: await toursVersion(appDb()),
    travel: await travelMeta(appDb()),
    weather: await weatherMeta(appDb()),
  }),
  ["versions"],
  { revalidate: 300 },
);

let versionsInMemory: { at: number; value: ReturnType<typeof cachedVersions> } | null = null;

function versions() {
  const now = Date.now();
  if (!versionsInMemory || now - versionsInMemory.at >= VERSIONS_IN_MEMORY_MS) {
    const value = cachedVersions();
    versionsInMemory = { at: now, value };
    value.catch(() => {
      if (versionsInMemory?.value === value) {
        versionsInMemory = null;
      }
    });
  }
  return versionsInMemory.value;
}

/** The import's version and the cached form's are part of the key: either change is read fresh. */
const cachedTours = unstable_cache(
  async (activity: TourActivity, _version: string | null) => packTours(activity, await loadTours(appDb(), activity)),
  ["tours", String(PACK_FORMAT)],
);
const toursInMemory = createMemo<Tour[]>();

function tours(activity: TourActivity, version: string | null) {
  const key = `${activity}|${version ?? ""}`;
  // Only the current import of each activity is kept.
  toursInMemory.retain((known) => !known.startsWith(`${activity}|`) || known === key);
  return toursInMemory.get(key, async () => unpackTours(await cachedTours(activity, version)));
}

const cachedTravelDay = unstable_cache(async (version: number, origin: string, date: string) =>
  loadTravelDay(appDb(), version, origin, date),
);
const travelInMemory = createMemo<TravelDay | null>();

function travelDay(version: number, origin: string, date: string) {
  // The live version and the one before it, which pages may still ask for for a few minutes.
  travelInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return travelInMemory.get(`${version}|${origin}|${date}`, async () => {
    const entries = await cachedTravelDay(version, origin, date);
    const decode = (base64: string) => decodeTravelRow(Buffer.from(base64, "base64"));
    return entries && { date, out: decode(entries.out), back: decode(entries.back) };
  });
}

const cachedWeatherDay = unstable_cache(async (version: number, date: string, window: string) =>
  loadWeatherDay(appDb(), version, date, window),
);
const weatherInMemory = createMemo<WeatherDay | null>();

function weatherDay(version: number, computedAt: string, date: string, window: string) {
  weatherInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return weatherInMemory.get(`${version}|${date}|${window}`, async () => {
    const data = await cachedWeatherDay(version, date, window);
    return (
      data && {
        asOf: computedAt,
        points: new Map(Object.entries(data).map(([id, values]) => [Number(id), unpackPointDay(values)])),
      }
    );
  });
}

export interface DaySearch {
  results: TourResults;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  /** The dates travel times exist for, or null before the first nightly run. */
  travelDates: Pick<TravelMeta, "firstDate" | "lastDate"> | null;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
  /** Whether there is a forecast for the day, so the results carry weather and ratings. */
  withWeather: boolean;
}

/** The day's travel times and forecast, when there are any for the date. */
async function dayData(activity: TourActivity, origin: TravelStop, date: string) {
  const current = await versions();
  const meta = current.travel;
  const covered = meta !== null && date >= meta.firstDate && date <= meta.lastDate;
  const forecast = current.weather;
  const withForecast = forecast !== null && date >= forecast.firstDate && date <= forecast.lastDate;
  const [travel, weather] = await Promise.all([
    covered ? travelDay(meta.version, origin.id, date) : null,
    withForecast
      ? weatherDay(forecast.version, forecast.computedAt, date, windowKey(ACTIVITY_PROFILES[activity].weather))
      : null,
  ]);
  return {
    toursVersion: current.tours,
    travel,
    weather,
    travelDates: meta && { firstDate: meta.firstDate, lastDate: meta.lastDate },
  };
}

export async function searchDay(search: TourSearch, origin: TravelStop, today: string): Promise<DaySearch> {
  const date = search.date ?? nextDay(today);
  const day = await dayData(search.activity, origin, date);
  const all = await tours(search.activity, day.toursVersion);
  return {
    results: filterTours(all, search, day.travel, day.weather),
    date,
    travelDates: day.travelDates,
    withTravel: day.travel !== null,
    withWeather: day.weather !== null,
  };
}

export interface TourDay extends Omit<DaySearch, "results"> {
  tour: TourSummary;
}

/**
 * One tour on one day, for its page; `date` null is tomorrow, as on the list. Null when no
 * tour has the id (any longer).
 */
export async function searchTour(
  id: number,
  date: string | null,
  origin: TravelStop,
  today: string,
): Promise<TourDay | null> {
  const day = date ?? nextDay(today);
  const current = await versions();
  for (const activity of ACTIVITIES) {
    const tour = (await tours(activity, current.tours)).find((candidate) => candidate.id === id);
    if (tour) {
      const data = await dayData(activity, origin, day);
      return {
        tour: summarizeTour(tour, data.travel, data.weather),
        date: day,
        travelDates: data.travelDates,
        withTravel: data.travel !== null,
        withWeather: data.weather !== null,
      };
    }
  }
  return null;
}
