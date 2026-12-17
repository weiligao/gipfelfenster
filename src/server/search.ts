import "server-only";
import { unstable_cache } from "next/cache";
import type { TourActivity } from "@/lib/tours/tour";
import { filterTours, type Tour } from "@/lib/tours/filter";
import { PACK_FORMAT, packTours, unpackTours } from "@/lib/tours/pack";
import type { TourResults } from "@/lib/tours/summary";
import { nextDay, type TourSearch } from "@/lib/tour-search";
import { HUBS } from "@/lib/travel/hubs";
import { joinedDay, type Catchments, type HubDay } from "@/lib/travel/join";
import { ORIGINS } from "@/lib/travel/origins";
import type { Journey } from "@/lib/travel/profile";
import { decodeTravelRow } from "@/lib/travel/rows";
import { findStops, stopIndex, type StopIndex } from "@/lib/travel/stop-search";
import type { TravelStop } from "@/lib/travel/stop";
import type { TravelDay } from "@/lib/travel/tour-day";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { unpackPointDay, windowKey } from "@/lib/weather/day";
import type { WeatherDay } from "@/lib/weather/tour";
import { toursVersion, loadTours } from "@/server/tours/load";
import { appDb } from "@/server/db/client";
import { createMemo } from "@/server/memo";
import { decodeCatchments } from "@/server/travel/catchments";
import {
  loadCatchments,
  loadHubLegs,
  loadStopNames,
  loadTravelDay,
  travelMeta,
  type TravelMeta,
} from "@/server/travel/store";
import { loadWeatherDay, weatherMeta } from "@/server/weather/store";
import { avalancheMeta, loadAvalancheDay } from "@/server/avalanche/store";
import type { AvalancheDay } from "@/lib/avalanche/bulletin";
import type { MeasuredSnow } from "@/lib/snow/stations";
import { loadMeasuredSnow, snowMeta } from "@/server/snow/store";
import type { RecentReports } from "@/lib/reports/recent";
import { loadRecentReports, reportsMeta } from "@/server/reports/store";

/**
 * The search behind the home page, with three layers so a search usually reads nothing:
 * 1. this instance's memory (`createMemo`): a warm instance answers from here;
 * 2. Next's data cache, shared by all instances and kept across deployments: read when an
 *    instance starts cold or a version changes. Billed per 8 KB read, so entries are compact;
 * 3. the database: read once per Camptocamp import and activity, once per nightly travel
 *    version, hub and date (and for home stops that aren't hubs, once per version and date for
 *    the catchments and per home stop for its legs), once per weather version, date and window, once per avalanche
 *    version and day, and once per version of the measured snow and of the reports (Neon's free
 *    plan allows 5 GB of transfer a month).
 * The versions are rechecked in memory every minute and in the data cache every 5 minutes.
 */

const VERSIONS_IN_MEMORY_MS = 60_000;

const cachedVersions = unstable_cache(
  async () => ({
    tours: await toursVersion(appDb()),
    travel: await travelMeta(appDb()),
    weather: await weatherMeta(appDb()),
    avalanche: await avalancheMeta(appDb()),
    snow: await snowMeta(appDb()),
    reports: await reportsMeta(appDb()),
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
const decode = (base64: string) => decodeTravelRow(Buffer.from(base64, "base64"));

function travelDay(version: number, origin: string, date: string) {
  // The live version and the one before it, which pages may still ask for for a few minutes.
  travelInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return travelInMemory.get(`${version}|${origin}|${date}`, async () => {
    const entries = await cachedTravelDay(version, origin, date);
    return entries && { date, out: decode(entries.out), back: decode(entries.back) };
  });
}

const cachedCatchments = unstable_cache(async (version: number, date: string) =>
  loadCatchments(appDb(), version, date),
);
const catchmentsInMemory = createMemo<Catchments | null>();

function catchments(version: number, date: string) {
  catchmentsInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return catchmentsInMemory.get(`${version}|${date}`, async () => {
    const data = await cachedCatchments(version, date);
    return data === null ? null : decodeCatchments(Buffer.from(data, "base64"));
  });
}

const cachedHubLegs = unstable_cache(async (version: number, hub: string, date: string) =>
  loadHubLegs(appDb(), version, hub, date),
);
/** A home stop's legs to and from a hub: only these are kept, a hub's whole legs take ~1 MB decoded. */
const legsInMemory = createMemo<Pick<HubDay, "toHub" | "fromHub"> | null>();

function homeLegs(version: number, hub: string, date: string, home: string) {
  legsInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return legsInMemory.get(`${version}|${hub}|${date}|${home}`, async () => {
    const rows = await cachedHubLegs(version, hub, date);
    const legs = (base64: string): Journey[] => decode(base64).get(home) ?? [];
    return rows && { toHub: legs(rows["to-hub"]), fromHub: legs(rows["from-hub"]) };
  });
}

const HUB_BY_ID = new Map(HUBS.map((hub) => [hub.id, hub]));

/** Stop names change with the yearly timetable at most: read once a day. */
const cachedStopNames = unstable_cache(async () => loadStopNames(appDb()), ["stop-names"], { revalidate: 86_400 });
const namesInMemory = createMemo<Map<string, string>>();

function stopNames(today: string) {
  namesInMemory.retain((known) => known === today);
  return namesInMemory.get(today, async () => new Map(await cachedStopNames()));
}

const indexInMemory = createMemo<StopIndex>();

/** The station field's suggestions for what was typed (`src/lib/travel/stop-search.ts`). */
export async function findStations(query: string, today: string): Promise<TravelStop[]> {
  indexInMemory.retain((known) => known === today);
  const index = await indexInMemory.get(today, async () =>
    stopIndex([...(await stopNames(today))].map(([id, name]) => ({ id, name }))),
  );
  return findStops(index, query);
}

/** The station travel starts from: the default, a hub or another stop; a number of no stop counts as none. */
async function origin(id: string | null, today: string): Promise<TravelStop> {
  if (id === null) {
    return ORIGINS[0];
  }
  const hub = HUB_BY_ID.get(id);
  if (hub) {
    return hub;
  }
  const name = (await stopNames(today)).get(id);
  return name === undefined ? ORIGINS[0] : { id, name };
}

/**
 * The day from `origin`: a hub's own journeys; any other stop's joined from its hubs'
 * (`src/lib/travel/join.ts`), or null when it has none, e.g. outside Switzerland.
 */
async function travelFrom(version: number, origin: string, date: string, today: string): Promise<TravelDay | null> {
  if (HUB_BY_ID.has(origin)) {
    return travelDay(version, origin, date);
  }
  const [index, names] = await Promise.all([catchments(version, date), stopNames(today)]);
  const hubs = index?.get(origin) ?? [];
  const days = await Promise.all(
    hubs.map(async (hub): Promise<HubDay | null> => {
      const [day, legs] = await Promise.all([
        travelDay(version, hub.id, date),
        homeLegs(version, hub.id, date, origin),
      ]);
      // The run's hub list can be newer than this deployment's: the stops name every hub.
      const name = HUB_BY_ID.get(hub.id)?.name ?? names.get(hub.id) ?? hub.id;
      return day && legs && { ...hub, name, out: day.out, back: day.back, ...legs };
    }),
  );
  return hubs.length > 0 && days.every((day): day is HubDay => day !== null) ? joinedDay(origin, date, days) : null;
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

const cachedAvalancheDay = unstable_cache(async (version: number, date: string) =>
  loadAvalancheDay(appDb(), version, date),
);
const avalancheInMemory = createMemo<AvalancheDay | null>();

function avalancheDay(version: number, date: string) {
  avalancheInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return avalancheInMemory.get(`${version}|${date}`, () => cachedAvalancheDay(version, date));
}

const cachedSnow = unstable_cache(async (version: number) => loadMeasuredSnow(appDb(), version));
const snowInMemory = createMemo<MeasuredSnow | null>();

function measuredSnow(version: number) {
  snowInMemory.retain((known) => Number(known) >= version - 1);
  return snowInMemory.get(String(version), () => cachedSnow(version));
}

const cachedReports = unstable_cache(async (version: number) => loadRecentReports(appDb(), version));
const reportsInMemory = createMemo<RecentReports | null>();

function recentReports(version: number) {
  reportsInMemory.retain((known) => Number(known) >= version - 1);
  return reportsInMemory.get(String(version), () => cachedReports(version));
}

export interface DaySearch {
  results: TourResults;
  /** The station travel starts from (`search.from`, or the default). */
  origin: TravelStop;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  /** The dates travel times exist for, or null before the first nightly run. */
  travelDates: Pick<TravelMeta, "firstDate" | "lastDate"> | null;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
  /** Whether there is a forecast for the day, so the results carry weather and ratings. */
  withWeather: boolean;
}

export async function searchDay(search: TourSearch, today: string): Promise<DaySearch> {
  const [current, from] = await Promise.all([versions(), origin(search.from, today)]);
  const date = search.date ?? nextDay(today);
  const meta = current.travel;
  const covered = meta !== null && date >= meta.firstDate && date <= meta.lastDate;
  const forecast = current.weather;
  const withForecast = forecast !== null && date >= forecast.firstDate && date <= forecast.lastDate;
  const bulletin = current.avalanche;
  const withBulletin = bulletin !== null && date >= bulletin.firstDate && date <= bulletin.lastDate;
  const snow = current.snow;
  const reports = current.reports;
  const [all, travel, weather, avalanche, measured, reported] = await Promise.all([
    tours(search.activity, current.tours),
    covered ? travelFrom(meta.version, from.id, date, today) : null,
    withForecast
      ? weatherDay(forecast.version, forecast.computedAt, date, windowKey(ACTIVITY_PROFILES[search.activity].weather))
      : null,
    withBulletin ? avalancheDay(bulletin.version, date) : null,
    // The latest measurements, whichever day is searched; only shown with a forecast.
    withForecast && snow !== null ? measuredSnow(snow.version) : null,
    // The reports of the days before today, whichever day is searched.
    reports && recentReports(reports.version),
  ]);
  return {
    results: filterTours(
      all,
      search,
      travel,
      weather,
      avalanche,
      measured,
      reports && reported && { data: reported, asOf: reports.computedAt, today },
    ),
    origin: from,
    date,
    travelDates: meta && { firstDate: meta.firstDate, lastDate: meta.lastDate },
    withTravel: travel !== null,
    withWeather: weather !== null,
  };
}
