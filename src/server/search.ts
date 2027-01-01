import "server-only";
import { gunzipSync, gzipSync } from "node:zlib";
import { unstable_cache } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/locale";
import { inLanguage } from "@/lib/tours/in-language";
import type { TourActivity } from "@/lib/tours/tour";
import {
  countNamed,
  filterTours,
  statedValues,
  surfaceAt,
  type ResultOptions,
  tourMarkers,
  tourSummary,
  tourStages,
  tourTrip,
  tourWaypoints,
  wildlifeAt,
  type DayData,
} from "@/lib/tours/filter";
import { favoriteDay, type FavoriteTour } from "@/lib/tours/favorites";
import type { StatedTimes } from "@/lib/tours/imported";
import type { SurfaceKm } from "@/lib/tours/surface";
import { typeCounts, type TypeCounts } from "@/lib/tours/type-counts";
import type { Tour } from "@/lib/tours/loaded";
import type { Sourced } from "@/lib/sourced";
import { MAX_TOUR_ID } from "@/lib/favorites";
import { PACK_FORMAT, packTours, unpackTours, type PackedTours } from "@/lib/tours/pack";
import type { TourMarker, TourResults, TourStages, TourWithRoutes, TripHalf, Waypoint } from "@/lib/tours/summary";
import { ACTIVITIES, daysBetween, nextDay, parseTourSearch, type TourSearch } from "@/lib/tour-search";
import { wordsOf } from "@/lib/search-words";
import { HUBS } from "@/lib/travel/hubs";
import { joinedDay, type HubDay } from "@/lib/travel/join";
import { ORIGINS } from "@/lib/travel/origins";
import type { Journey } from "@/lib/travel/profile";
import { decodeBikeRow } from "@/lib/travel/bike-rows";
import { decodeTravelRow } from "@/lib/travel/rows";
import { findStops, stopIndex, type StopIndex } from "@/lib/travel/stop-search";
import type { TravelStop } from "@/lib/travel/stop";
import type { TravelDay } from "@/lib/travel/tour-day";
import { ACTIVITY_PROFILES, travelsWithBike, isOnSnow } from "@/lib/activities";
import { unpackPointDay, windowKey } from "@/lib/weather/day";
import type { ShownForecast } from "@/lib/weather/maps";
import { linkOf, type HutLink, type WeatherDay } from "@/lib/weather/tour";
import { trailKeyOf } from "@/lib/places/links";
import { findTour, loadSameAs, loadTours } from "@/server/tours/load";
import { appDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import { createMemo } from "@/server/memo";
import { decodeCatchments } from "@/server/travel/catchments";
import {
  loadBikeHubLegs,
  loadBikeTravelDay,
  loadCatchments,
  loadHubLegs,
  loadStopNames,
  loadTravelDay,
  type TravelMeta,
} from "@/server/travel/store";
import { loadWeatherDay } from "@/server/weather/store";
import { loadAvalancheDay } from "@/server/avalanche/store";
import { loadMeasuredSnow } from "@/server/snow/store";
import { loadPlaceLinks } from "@/server/places/store";
import type { TrailClosures } from "@/lib/notices/closures";
import type { FiringNotices } from "@/lib/notices/firing";
import { loadTrailClosures } from "@/server/closures/store";
import { loadFiringNotices } from "@/server/firing/store";
import type { TourWildlife, WildlifeNotices } from "@/lib/notices/wildlife";
import { loadWildlifeZones } from "@/server/wildlife/store";
import type { RecentReports } from "@/lib/reports/recent";
import { loadRecentReports } from "@/server/reports/store";
import { liveVersions, type Versions } from "@/server/versions";

/**
 * The search behind the home page, with three layers so a search usually reads nothing:
 * 1. this instance's memory (`createMemo`): a warm instance answers from here;
 * 2. Next's data cache, shared by all instances and kept across deployments: read when an
 *    instance starts cold or a version changes. Billed per 8 KB read, so entries are compact;
 * 3. the database: read once per Camptocamp import and activity, once per nightly travel
 *    version, hub and date (and for home stops that aren't hubs, once per version and date for
 *    the catchments and per home stop for its legs), once per weather version, date and window, once per avalanche
 *    version and day, and once per version of the measured snow, of the reports, of the closures, of the firing
 *    notices and, for a tour's page only, of the wildlife zones (Neon's free plan allows 5 GB of transfer a month).
 * The versions are rechecked in memory every minute and in the data cache every 5 minutes, or read
 * from the database when nobody visited for longer.
 */

const VERSIONS_IN_MEMORY_MS = 60_000;

const cachedVersions = unstable_cache(
  async () => ({ readAt: Date.now(), versions: await liveVersions(appDb()) }),
  ["versions-read-at"],
  { revalidate: 300 },
);

/** Longer than the data cache takes to recheck while the site has visitors. */
const MAX_VERSIONS_AGE_MS = 10 * 60_000;

/**
 * The data cache answers with an expired entry, however old, and refreshes it only for the next visitor: after a
 * quiet night the first one would see the evening's forecast. Too old an entry is read from the database instead.
 */
async function recentVersions(): Promise<Versions> {
  const { readAt, versions } = await cachedVersions();
  if (Date.now() - readAt <= MAX_VERSIONS_AGE_MS) {
    return versions;
  }
  try {
    return await liveVersions(appDb());
  } catch (err) {
    unstable_rethrow(err);
    // While the database is down, the data cache still has everything of the older versions.
    // eslint-disable-next-line no-console -- otherwise nothing would tell why the data is old.
    console.error("Reading the live versions failed, using older ones", err);
    return versions;
  }
}

let versionsInMemory: { at: number; value: Promise<Versions> } | null = null;

function versions() {
  const now = Date.now();
  if (!versionsInMemory || now - versionsInMemory.at >= VERSIONS_IN_MEMORY_MS) {
    const value = recentVersions();
    versionsInMemory = { at: now, value };
    value.catch(() => {
      if (versionsInMemory?.value === value) {
        versionsInMemory = null;
      }
    });
  }
  return versionsInMemory.value;
}

/** Large entries are compressed: the data cache skips one over 2 MB and bills the rest by size. */
const compressed = (value: unknown) => gzipSync(JSON.stringify(value)).toString("base64");
const decompressed = <T>(stored: string) => JSON.parse(gunzipSync(Buffer.from(stored, "base64")).toString("utf8")) as T;

/** By ID, for a tour's own page: its URL doesn't say the activity. */
const cachedTourPlace = unstable_cache(
  async (id: number, _version: string | null) => findTour(appDb(), id),
  // Not "tour-place-surface-stops", whose entries have no walks: the data cache outlives a deployment.
  ["tour-place-walks"],
);

const cachedSameAs = unstable_cache(async (_version: string | null) => loadSameAs(appDb()), ["same-as"]);
const sameAsInMemory = createMemo<ReadonlyMap<number, number>>();

/** The ID a tour is listed with: its own, or that of the tour it is the same as. */
export async function listedAs(): Promise<(id: number) => number> {
  const { tours: version } = await versions();
  const key = version ?? "";
  sameAsInMemory.retain((known) => known === key);
  const sameAs = await sameAsInMemory.get(key, async () => new Map(await cachedSameAs(version)));
  return (id) => sameAs.get(id) ?? id;
}

/** The import's version and the cached form's are part of the key: either change is read fresh. */
const cachedTours = unstable_cache(
  async (activity: TourActivity, _version: string | null) =>
    compressed(packTours(activity, await loadTours(appDb(), activity))),
  ["tours", String(PACK_FORMAT)],
);
const toursInMemory = createMemo<Tour[]>();

function tours(activity: TourActivity, version: string | null) {
  const key = `${activity}|${version ?? ""}`;
  // Only the current import of each activity is kept.
  toursInMemory.retain((known) => !known.startsWith(`${activity}|`) || known === key);
  return toursInMemory.get(key, async () =>
    unpackTours(decompressed<PackedTours>(await cachedTours(activity, version))),
  );
}

const shownTours = new WeakMap<Tour[], Map<Locale, Tour[]>>();

/** The tours with the titles of a language, made once per import: what is worked out from a tour is kept with it. */
function shownIn(all: Tour[], locale: Locale): Tour[] {
  const known = shownTours.get(all) ?? new Map<Locale, Tour[]>();
  shownTours.set(all, known);
  const shown = known.get(locale) ?? inLanguage(all, locale);
  known.set(locale, shown);
  return shown;
}

/**
 * One version's values in this instance's memory. Kept are the live version and the one
 * before it, which pages may still ask for for a few minutes.
 */
function versionMemo<T>() {
  const memo = createMemo<T>();
  return (version: number, key: readonly string[], load: () => Promise<T>): Promise<T> => {
    memo.retain((known) => Number(known.split("|")[0]) >= version - 1);
    return memo.get([version, ...key].join("|"), load);
  };
}

/** `load` through the data cache. `name` tells its entries apart from every other loader's. */
function cached<Args extends string[], T>(name: string, load: (db: Db, version: number, ...args: Args) => Promise<T>) {
  return unstable_cache(async (version: number, ...args: Args) => load(appDb(), version, ...args), [name]);
}

/** `load` through memory and the data cache; memory holds what `decode` makes of the cached form. */
function versioned<Args extends string[], Stored, T>(
  name: string,
  load: (db: Db, version: number, ...args: Args) => Promise<Stored | null>,
  decode: (stored: Stored, ...args: Args) => T,
) {
  const read = cached(name, load);
  const memo = versionMemo<T | null>();
  return (version: number, ...args: Args) =>
    memo(version, args, async () => {
      const stored = await read(version, ...args);
      return stored === null ? null : decode(stored, ...args);
    });
}

const decodeRow = (base64: string) => decodeTravelRow(Buffer.from(base64, "base64"));
const asStored = <T>(stored: T) => stored;

const travelDay = versioned("travel-day", loadTravelDay, (rows, _origin, date): TravelDay => ({
  date,
  out: decodeRow(rows.out),
  back: decodeRow(rows.back),
}));
const decodeBike = (bike: string, normal: string) => decodeBikeRow(Buffer.from(bike, "base64"), decodeRow(normal));

/** Null, like a day without travel times, until the first run that stores journeys with a bike. */
const bikeTravelDay = versioned("bike-travel-day", loadBikeTravelDay, (rows, _origin, date): TravelDay => ({
  date,
  out: decodeBike(rows["bike-out"], rows.out),
  back: decodeBike(rows["bike-back"], rows.back),
}));
const catchments = versioned("catchments", loadCatchments, (data) => decodeCatchments(Buffer.from(data, "base64")));
/** Node ID → its forecast, by date and window. */
const weatherPoints = versioned(
  // Not "weather-day", whose entries weren't compressed: the data cache outlives a deployment.
  "weather-day-gzip",
  async (db, version, date: string, window: string) => {
    const data = await loadWeatherDay(db, version, date, window);
    return data && compressed(data);
  },
  (stored) =>
    new Map(
      Object.entries(decompressed<Record<string, (number | null)[]>>(stored)).map(([id, values]) => [
        Number(id),
        unpackPointDay(values),
      ]),
    ),
);
const avalancheDay = versioned("avalanche-day", loadAvalancheDay, asStored);
const measuredSnow = versioned("measured-snow", loadMeasuredSnow, asStored);
const recentReports = versioned(
  // Not "recent-reports", whose entries weren't compressed.
  "recent-reports-gzip",
  async (db, version) => {
    const data = await loadRecentReports(db, version);
    return data && compressed(data);
  },
  (stored) => decompressed<RecentReports>(stored),
);

const trailClosures = versioned(
  "trail-closures",
  async (db, version) => {
    const data = await loadTrailClosures(db, version);
    return data && compressed(data);
  },
  (stored) => decompressed<TrailClosures>(stored),
);

const firingNotices = versioned(
  "firing-notices",
  async (db, version) => {
    const data = await loadFiringNotices(db, version);
    return data && compressed(data);
  },
  (stored) => decompressed<FiringNotices>(stored),
);

const wildlifeZones = versioned(
  "wildlife-zones",
  async (db, version) => {
    const data = await loadWildlifeZones(db, version);
    return data && compressed(data);
  },
  (stored) => decompressed<WildlifeNotices>(stored),
);

const placeLinks = versioned("place-links", loadPlaceLinks, asStored);

const cachedHubLegs = cached("hub-legs", loadHubLegs);
/** A home stop's legs to and from a hub: only these are kept, a hub's whole legs take ~1 MB decoded. */
const legsInMemory = versionMemo<Pick<HubDay, "toHub" | "fromHub"> | null>();

const cachedBikeHubLegs = cached("bike-hub-legs", loadBikeHubLegs);

function homeLegs(version: number, hub: string, date: string, home: string, withBike: boolean) {
  return legsInMemory(version, [hub, date, home, withBike ? "bike" : ""], async () => {
    if (withBike) {
      const rows = await cachedBikeHubLegs(version, hub, date);
      return (
        rows && {
          toHub: decodeBike(rows["bike-to-hub"], rows["to-hub"]).get(home) ?? [],
          fromHub: decodeBike(rows["bike-from-hub"], rows["from-hub"]).get(home) ?? [],
        }
      );
    }
    const rows = await cachedHubLegs(version, hub, date);
    const legs = (base64: string): Journey[] => decodeRow(base64).get(home) ?? [];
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
 * With a bike, only on the trips that take one.
 */
async function travelFrom(
  version: number,
  origin: string,
  date: string,
  today: string,
  withBike: boolean,
): Promise<TravelDay | null> {
  const dayFrom = withBike ? bikeTravelDay : travelDay;
  if (HUB_BY_ID.has(origin)) {
    return dayFrom(version, origin, date);
  }
  const [index, names] = await Promise.all([catchments(version, date), stopNames(today)]);
  const hubs = index?.get(origin) ?? [];
  const days = await Promise.all(
    hubs.map(async (hub): Promise<HubDay | null> => {
      const [day, legs] = await Promise.all([
        dayFrom(version, hub.id, date),
        homeLegs(version, hub.id, date, origin, withBike),
      ]);
      // The run's hub list can be newer than this deployment's: the stops name every hub.
      const name = HUB_BY_ID.get(hub.id)?.name ?? names.get(hub.id) ?? hub.id;
      return day && legs && { ...hub, name, out: day.out, back: day.back, ...legs };
    }),
  );
  return hubs.length > 0 && days.every((day): day is HubDay => day !== null) ? joinedDay(origin, date, days) : null;
}

async function weatherDay(
  version: number,
  computedAt: string,
  date: string,
  window: string,
): Promise<WeatherDay | null> {
  const points = await weatherPoints(version, date, window);
  return points && { asOf: computedAt, points };
}

interface SearchedDay {
  /** The station travel starts from (`search.from`, or the default). */
  origin: TravelStop;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  /** The dates travel times exist for and when they were computed, or null before the first nightly run. */
  travelDates: Pick<TravelMeta, "firstDate" | "lastDate" | "computedAt"> | null;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
  /** Whether there is a forecast for the day, so the results carry weather and ratings. */
  withWeather: boolean;
  /** That forecast, for the map's weather layers; null without one. */
  forecast: ShownForecast | null;
  /** The day's avalanche bulletin, for the map; null without one. */
  bulletin: ShownForecast | null;
}

export interface DaySearch extends SearchedDay {
  results: TourResults;
}

/** What the search's day needs, from memory, the data cache or the database. */
async function dayOf(search: TourSearch, today: string, locale: Locale) {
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
  const closures = ACTIVITY_PROFILES[search.activity].closuresOn.length > 0 ? current.closures : null;
  const { firing, links } = current;
  const [all, travel, weather, avalanche, measured, reported, closed, fired, linked] = await Promise.all([
    tours(search.activity, current.tours),
    covered ? travelFrom(meta.version, from.id, date, today, travelsWithBike(search.activity)) : null,
    withForecast
      ? weatherDay(forecast.version, forecast.computedAt, date, windowKey(ACTIVITY_PROFILES[search.activity].weather))
      : null,
    withBulletin ? avalancheDay(bulletin.version, date) : null,
    // The latest measurements, whichever day is searched; only shown with a forecast.
    withForecast && snow !== null ? measuredSnow(snow.version) : null,
    // The reports of the days before today, whichever day is searched.
    reports && recentReports(reports.version),
    closures && trailClosures(closures.version),
    firing && firingNotices(firing.version),
    links && placeLinks(links.version),
  ]);
  const data: DayData = {
    travel,
    weather,
    avalanche,
    snow: measured,
    reports: reports && reported && { data: reported, asOf: reports.computedAt, today },
    closures: closures && closed && { data: closed, asOf: closures.computedAt, date },
    firing: firing && fired && { data: fired, asOf: firing.computedAt, date },
    links: links && linked && { data: linked, asOf: links.computedAt },
  };
  return { all: shownIn(all, locale), data, from, date, meta, forecast, bulletin };
}

/** What a page says of the day it shows. */
function described({ data, from, date, meta, forecast, bulletin }: Awaited<ReturnType<typeof dayOf>>): SearchedDay {
  return {
    origin: from,
    date,
    travelDates: meta && { firstDate: meta.firstDate, lastDate: meta.lastDate, computedAt: meta.computedAt },
    withTravel: data.travel !== null,
    withWeather: data.weather !== null,
    forecast: forecast && data.weather && { version: forecast.version, day: date, asOf: forecast.computedAt },
    bulletin: bulletin && data.avalanche && { version: bulletin.version, day: date, asOf: data.avalanche.publishedAt },
  };
}

export async function searchDay(
  search: TourSearch,
  today: string,
  locale: Locale = DEFAULT_LOCALE,
  options?: ResultOptions,
): Promise<DaySearch> {
  const day = await dayOf(search, today, locale);
  return { results: filterTours(day.all, search, day.data, options), ...described(day) };
}

/** How many tours an activity has, for its page. */
export async function countTours(activity: TourActivity): Promise<TypeCounts> {
  const { tours: version } = await versions();
  return typeCounts(activity, await tours(activity, version));
}

/** How many tours of the other activities a search by name finds, whatever the filters say; empty without a name. */
export async function countOtherActivities(
  { text, activity: searched }: Pick<TourSearch, "text" | "activity">,
  locale: Locale,
): Promise<{ activity: TourActivity; count: number }[]> {
  if (wordsOf(text).length === 0) {
    return [];
  }
  const { tours: version } = await versions();
  const counts = await Promise.all(
    ACTIVITIES.filter((activity) => activity !== searched).map(async (activity) => ({
      activity,
      count: countNamed(shownIn(await tours(activity, version), locale), text),
    })),
  );
  return counts.filter(({ count }) => count > 0);
}

/**
 * A tour for its own page, on that day and from that station; `listedAs` when it is listed under another ID, as both are
 * the same tour. Null when there is none.
 */
export async function searchTourPage(
  id: number,
  { date, from }: Pick<TourSearch, "date" | "from">,
  today: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<
  | (SearchedDay & {
      tour: TourWithRoutes;
      stated: Sourced<StatedTimes>;
      /** Null when it isn't known. */
      surface: Sourced<SurfaceKm> | null;
      /** Null for a tour that isn't on snow. */
      wildlife: Sourced<TourWildlife> | null;
      /** The website of a cross-country trail's center, club or region; null where none is known. */
      localSite: Sourced<HutLink> | null;
      stages: TourStages;
      waypoints: Waypoint[];
      out: TripHalf;
      back: TripHalf;
    })
  | { listedAs: number }
  | null
> {
  if (!Number.isInteger(id) || id < 1 || id > MAX_TOUR_ID) {
    return null;
  }
  const current = await versions();
  const place = await cachedTourPlace(id, current.tours);
  if (place && place.listedAs !== id) {
    return { listedAs: place.listedAs };
  }
  if (!place) {
    return null;
  }
  const search = { ...parseTourSearch({}), activity: place.activity, date, from };
  const day = await dayOf(search, today, locale);
  const tour = tourSummary(day.all, id, search, day.data);
  const loaded = day.all.find((candidate) => candidate.id === id);
  const { wildlife: zones, walks } = current;
  const wildlife = zones && isOnSnow(ACTIVITY_PROFILES[place.activity]) ? await wildlifeZones(zones.version) : null;
  return tour && loaded
    ? {
        tour,
        stated: statedValues(loaded, place.stated),
        surface: place.surface && surfaceAt(loaded, place.surface),
        wildlife: zones && wildlife && wildlifeAt(loaded, { data: wildlife, date: day.date, asOf: zones.computedAt }),
        localSite: linkOf(trailKeyOf(tour.url) ?? "", day.data.links),
        stages: tourStages(loaded, day.all, day.data),
        ...tourTrip(loaded, day, tour.travel, walks && { distances: place.stopDistances, asOf: walks.computedAt }),
        waypoints: tourWaypoints(loaded, day.data, place.stops),
        ...described(day),
      }
    : null;
}

/** Whether a tour is listed in its activity. */
export async function listed(): Promise<(tour: { id: number; activity: TourActivity }) => Promise<boolean>> {
  const { tours: version } = await versions();
  return async ({ id, activity }) => (await tours(activity, version)).some((tour) => tour.id === id);
}

/** These tours, all of them listed, on every day with a forecast from today on, whatever the filters say. */
export async function searchFavorites(
  favorites: readonly { id: number; activity: TourActivity }[],
  from: string | null,
  today: string,
  locale: Locale,
): Promise<{ origin: TravelStop; tours: FavoriteTour[] }> {
  const { weather } = await versions();
  // Before the first forecast, and with one that has run out, the travel of tomorrow alone.
  const dates = weather ? daysBetween(today > weather.firstDate ? today : weather.firstDate, weather.lastDate) : [];
  const shownDates = dates.length > 0 ? dates : [nextDay(today)];
  const activities = [...new Set(favorites.map(({ activity }) => activity))];
  const perActivity = await Promise.all(
    activities.map(async (activity) => {
      const search = { ...parseTourSearch({}), activity, from };
      const days = await Promise.all(shownDates.map((date) => dayOf({ ...search, date }, today, locale)));
      const ids = favorites.filter((favorite) => favorite.activity === activity).map(({ id }) => id);
      return ids.flatMap((id): FavoriteTour[] => {
        const summaries = days.flatMap(({ all, data, date }) => {
          // Alone, so that its variants aren't looked for on every day.
          const own = all.filter((tour) => tour.id === id);
          const summary = tourSummary(own, id, search, data);
          return summary ? [{ summary, data, date }] : [];
        });
        const [first] = summaries;
        return first
          ? [
              {
                id,
                activity,
                title: first.summary.title,
                lang: first.summary.lang,
                grade: first.summary.grade,
                site: first.summary.site,
                ascentM: first.summary.ascentM,
                descentM: first.summary.descentM,
                climbNote: first.summary.climbNote,
                days: summaries.map(({ summary, data, date }) =>
                  favoriteDay(summary, {
                    date,
                    withTravel: data.travel !== null,
                    withWeather: data.weather !== null,
                    withBulletin: data.avalanche !== null,
                  }),
                ),
              },
            ]
          : [];
      });
    }),
  );
  return { origin: await origin(from, today), tours: perActivity.flat() };
}

/** Every tour of the same search, whichever page it asks for, as markers for the map. */
export async function searchMarkers(
  search: TourSearch,
  today: string,
  locale: Locale = DEFAULT_LOCALE,
  options?: Pick<ResultOptions, "hidden">,
): Promise<TourMarker[]> {
  const { all, data } = await dayOf(search, today, locale);
  return tourMarkers(all, search, data, options);
}

/** One tour of the same search with its values for the day, or null when the search doesn't find it. */
export async function searchTour(
  id: number,
  search: TourSearch,
  today: string,
  locale: Locale = DEFAULT_LOCALE,
): Promise<TourWithRoutes | null> {
  const { all, data } = await dayOf(search, today, locale);
  return tourSummary(all, id, search, data);
}
