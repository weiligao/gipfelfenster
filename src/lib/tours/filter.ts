import { ACTIVITY_PROFILES, mayRateNothing, showsClosures } from "../activities";
import { BARRIER_FREE_LEVELS, barrierFreeLevel } from "../grades";
import type { Sourced } from "../sourced";
import { ratingRank, type Rating } from "../ratings";
import { fold, wordsOf } from "../search-words";
import {
  gradesOf,
  PAGE_SIZE,
  type MinRating,
  type Range,
  type SortOrder,
  type TourSearch,
  type TourSort,
} from "../tour-search";
import type { TravelStop } from "../travel/stop";
import { wayBack, wayThere, tourTravel, type TourTravel, type TravelDay } from "../travel/tour-day";
import { sunriseMinutes, sunsetMinutes } from "../sun";
import { stopWalk, type StopDistances } from "../walks/to-stop";
import { blocksTour, closuresOn, type TrailClosures } from "../notices/closures";
import { firingOn, type FiringNotices } from "../notices/firing";
import { wildlifeOn, type TourWildlife, type WildlifeNotices } from "../notices/wildlife";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { hasMoreReports, isRecent, shownReports, type RecentReports } from "../reports/recent";
import { stopKey } from "../places/links";
import { linkOf, tourPlaces, tourWeather, type LinksData, type WeatherDay } from "../weather/tour";
import {
  CLOSURE_SOURCE,
  FERRATA_GRADE_SOURCE,
  FIRING_SOURCE,
  REPORT_SOURCE,
  SKI_STYLE_SOURCE,
  siteOf,
  SUN_SOURCE,
  TOUR_SOURCES,
  WEATHER_SOURCE,
  WILDLIFE_SOURCE,
} from "./sources";
import { hasStops, unknownEnd } from "./ends";
import { isDirected, journeyEnds, traverseEnds } from "./journey-ends";
import type { StatedTimes } from "./imported";
import type { SurfaceKm } from "./surface";
import type { Tour, TourSourceLink } from "./loaded";
import {
  type OtherRoute,
  type LeftOutBy,
  type RemoteEnd,
  type SimilarTour,
  type TourMarker,
  type TourResults,
  type TourStages,
  type TripHalf,
  type Waypoint,
  type Variant,
  type TourSummary,
  type TourWithRoutes,
} from "./summary";
import { climbNote } from "./climb-from";
import { stagesBeside } from "./stages";
import { inGroupOrder } from "./variant-group";
import { shownTitle } from "./titles";
import { areVariants, shownTarget } from "./variants";

/**
 * Filtering, sorting and paging of the tours, in memory: the server loads (and
 * caches) every tour of an activity once, so a search costs no database read.
 */

/** `value` within `range` (null ends open); an unknown value passes only an open range. */
function within(value: number | null, range: Range): boolean {
  if (value === null) {
    return range.min === null && range.max === null;
  }
  return (range.min === null || value >= range.min) && (range.max === null || value <= range.max);
}

/** Whether every one of `words` is somewhere in the tour's title, as shown or as its source lists it, or its target's name: "horn" finds "Stockhorn". */
function mentions(tour: Tour, words: readonly string[]): boolean {
  if (words.length === 0) {
    return true;
  }
  const names = fold(`${tour.title} ${tour.shown?.title ?? ""} ${shownTarget(tour)?.name ?? ""}`);
  return words.every((word) => names.includes(word));
}

/** The ranks of the main grades chosen; null for all, tours without a grade included. */
function gradeRanks({ activity, grade: { min, max } }: TourSearch): Set<number> | null {
  if (min === null && max === null) {
    return null;
  }
  // The places count from 1.
  const chosen = gradesOf(activity).slice((min ?? 1) - 1, max ?? undefined);
  return new Set(chosen.flatMap(({ ranks }) => ranks));
}

/** Whether a tour is barrier-free and has one of the levels chosen; every tour passes without that filter. */
function passesBarrierFree({ grade }: Tour, { barrierFree }: TourSearch): boolean {
  if (barrierFree === null) {
    return true;
  }
  const level = grade && barrierFreeLevel(grade.original);
  // The places count from 1.
  return level !== null && within(BARRIER_FREE_LEVELS.indexOf(level) + 1, barrierFree);
}

/** Whether a tour is groomed for the style chosen; an unknown style passes only without a choice. */
const passesSkiStyle = ({ skiStyles }: Tour, { skiStyle }: TourSearch): boolean =>
  skiStyle === null || skiStyles.includes(skiStyle);

type ForecastData = Pick<DayData, "weather" | "avalanche" | "snow" | "links">;

/** Each tour's forecast as last worked out, and the data it is from. */
const lastForecasts = new WeakMap<Tour, { from: readonly unknown[]; forecast: TourSummary["weather"] }>();

/**
 * The tour's forecast and ratings, the costly part of a search: kept until another day or newer data is asked for.
 * The server keeps the tours and each version's data in memory, so the same objects mean the same forecast.
 */
function weatherOf(tour: Tour, data: ForecastData): TourSummary["weather"] {
  // `weather` and `links` are made anew for each search, around the same data.
  const from = [data.weather?.points, data.avalanche, data.snow, data.links?.data];
  const last = lastForecasts.get(tour);
  if (last && from.every((value, i) => value === last.from[i])) {
    return last.forecast;
  }
  const forecast = forecastOf(tour, data);
  lastForecasts.set(tour, { from, forecast });
  return forecast;
}

function forecastOf(tour: Tour, { weather, avalanche, snow, links }: ForecastData): TourSummary["weather"] {
  const value = weather && tourWeather(tour, weather, ACTIVITY_PROFILES[tour.activity], avalanche, snow, links);
  return (
    value && {
      value,
      source: { name: WEATHER_SOURCE.name, url: WEATHER_SOURCE.url },
      license: WEATHER_SOURCE.license,
      asOf: weather.asOf,
      // Aggregated over the activity's window from the hourly forecast.
      method: "calculated",
    }
  );
}

/** The reports run's data, when it was stored, and today (YYYY-MM-DD, Swiss time). */
interface ReportsToday {
  data: RecentReports;
  asOf: string;
  today: string;
}

/** A notices run's data, when it was stored, and the day searched (YYYY-MM-DD). */
interface NoticesOnDay<T> {
  data: T;
  asOf: string;
  date: string;
}

/** What is known for the day searched, beside the tours; each null when there is none for it. */
export interface DayData {
  travel: TravelDay | null;
  weather: WeatherDay | null;
  avalanche: AvalancheDay | null;
  /** The snow measured near each waypoint; it doesn't change a rating. */
  snow: MeasuredSnow | null;
  reports: ReportsToday | null;
  closures: NoticesOnDay<TrailClosures> | null;
  firing: NoticesOnDay<FiringNotices> | null;
  /** The websites of huts, inns and lifts, whichever day is searched. */
  links: LinksData | null;
}

function reportsOf(tour: Tour, reports: ReportsToday | null): Pick<TourSummary, "reports" | "moreReports"> {
  // Reports are Camptocamp outings: they belong to the tour's Camptocamp entries, also when another
  // source's is the one shown.
  const camptocamp = [...tour.sources.map((link) => ({ ...link, id: tour.id })), ...tour.alsoAt].filter(
    ({ source }) => source === "camptocamp",
  );
  const [page] = camptocamp;
  const ids = camptocamp.map(({ id }) => id);
  const value = reports && page && shownReports(reports.data, { ids, activity: tour.activity }, reports.today);
  if (!value) {
    return { reports: null, moreReports: false };
  }
  return {
    reports: {
      value,
      source: { name: REPORT_SOURCE.name, url: page.url },
      license: REPORT_SOURCE.license,
      asOf: reports.asOf,
      method: "stated",
    },
    moreReports: hasMoreReports(reports.data, ids),
  };
}

function closuresOf(tour: Tour, closures: NoticesOnDay<TrailClosures> | null): TourSummary["closures"] {
  if (!closures || !showsClosures(tour.activity)) {
    return null;
  }
  const { name, url, license } = CLOSURE_SOURCE;
  return {
    value: closuresOn(closures.data, tour.id, closures.date),
    source: { name, url },
    license,
    asOf: closures.asOf,
    method: "stated",
  };
}

/** Its source's times, for the tour's own page only: the list, the filters and the ratings don't use them. */
export function statedValues({ sources: [primary] }: Tour, stated: StatedTimes): Sourced<StatedTimes> {
  return sourcedFrom(primary, stated, "stated");
}

/** Its surface, for the tour's own page only, like the stated values. */
export function surfaceAt({ sources: [primary] }: Tour, surface: SurfaceKm): Sourced<SurfaceKm> {
  return sourcedFrom(primary, surface, "calculated");
}

/** The wildlife zones on it, for the tour's own page only, like the stated values. */
export function wildlifeAt(tour: Tour, { data, date, asOf }: NoticesOnDay<WildlifeNotices>): Sourced<TourWildlife> {
  const { name, url, license } = WILDLIFE_SOURCE;
  // The highest waypoint comes first.
  const [place] = [...tour.points, ...tour.accessPoints];
  return {
    value: wildlifeOn(data, tour.id, date, place?.position ?? null),
    source: { name, url },
    license,
    asOf,
    method: "stated",
  };
}

function firingAt(tour: Tour, firing: NoticesOnDay<FiringNotices> | null): TourSummary["firing"] {
  if (!firing) {
    return null;
  }
  const { name, url, license } = FIRING_SOURCE;
  return {
    value: firingOn(firing.data, tour.id, firing.date),
    source: { name, url },
    license,
    asOf: firing.asOf,
    method: "stated",
  };
}

function sourcedFrom<T>(link: TourSourceLink, value: T, method: Sourced<T>["method"]): Sourced<T> {
  const { name, license } = TOUR_SOURCES[link.source];
  return { value, source: { name, url: link.url }, license, asOf: link.fetchedAt, method };
}

function gradeOf({ from, ...value }: NonNullable<Tour["grade"]>, primary: TourSourceLink): TourSummary["grade"] {
  if (!from) {
    return sourcedFrom(primary, value, "parsed");
  }
  const { name, license } = FERRATA_GRADE_SOURCE;
  return { value, source: { name, url: from.url }, license, asOf: from.fetchedAt, method: "parsed" };
}

function skiStylesOf({ skiStyles }: Tour, { url, fetchedAt }: TourSourceLink): TourSummary["skiStyles"] {
  const { name, license } = SKI_STYLE_SOURCE;
  // Read in the same run as the trail.
  return skiStyles.length === 0
    ? null
    : { value: skiStyles, source: { name, url }, license, asOf: fetchedAt, method: "stated" };
}

/** The other sources' entries of the tour, each page once and without its own: both directions of a SchweizMobil route have one. */
function similarTo({ sources, alsoAt }: Tour): SimilarTour[] {
  const own = new Set(sources.map(({ url }) => url));
  return alsoAt
    .filter(({ url }) => !own.has(url))
    .map((link) => ({
      site: siteOf(link),
      url: link.url,
      ...shownTitle(link),
    }));
}

/** Another route next to `tour`: "Target: route", without the target where it is the same. */
function asRouteBeside(tour: Tour, other: Tour): OtherRoute {
  const [heading] = shownTitle(tour).title.split(": ");
  const route = asRoute(other);
  const { title } = route;
  return title.startsWith(`${heading}: `) ? { ...route, title: title.slice(title.indexOf(": ") + 2) } : route;
}

function asRoute(tour: Tour): OtherRoute {
  const { id, title, lang, site, source, readAt, ascentM, descentM, climbNote: note, grade } = summary(tour, null);
  return {
    id,
    title,
    lang,
    site,
    source,
    readAt,
    ascentM,
    descentM,
    climbNote: note,
    grade: grade && { ...grade, value: grade.value.label },
  };
}

/** The previous and next stages of a tour, with their values for the day. */
export function tourStages(tour: Tour, tours: readonly Tour[], data: DayData): TourStages {
  const { previous, next } = stagesBeside(tour, tours);
  const onThatDay = (stage: Tour): Variant => ({ ...asRoute(stage), ...onDay(stage, data) });
  return { previous: previous.map(onThatDay), next: next.map(onThatDay) };
}

type Half = "out" | "back";
type HalfWithoutWalk = Omit<TripHalf, "walk">;

function sunAt(half: Half, { position }: AccessPoint, { sources: [primary] }: Tour, date: string): Sourced<number> {
  const { name, url, license } = SUN_SOURCE;
  return {
    value: half === "out" ? sunriseMinutes(date, position) : sunsetMinutes(date, position),
    source: { name, url },
    license,
    // The equations don't age; the place is as its source had it then.
    asOf: primary.fetchedAt,
    method: "calculated",
  };
}

/** The journey to where a tour starts, or home from where it ends. */
function tripHalf(half: Half, end: Tour["accessPoints"][number] | null, tour: Tour, day: TripDay): HalfWithoutWalk {
  const { travel: rules } = ACTIVITY_PROFILES[tour.activity];
  const travel = day.data.travel;
  const found =
    half === "out" ? travel && end && wayThere(end.stops, travel, rules) : travel && end && wayBack(end, travel, rules);
  return {
    date: day.date,
    placeId: end?.id ?? null,
    travel: found,
    stop: end?.stops[0] ?? null,
    sun: end && sunAt(half, end, tour, day.date),
    remote: end && remoteEnd(end, day.data.links),
    page: { url: tour.sources[0].url, site: siteOf(tour.sources[0]) },
    hasTimes: travel !== null,
  };
}

interface TripDay {
  /** YYYY-MM-DD. */
  date: string;
  data: DayData;
}

type AccessPoint = Tour["accessPoints"][number];

/** Where the tour's own travel starts and ends: at any of its access points if its direction isn't known. */
function travelEnds(tour: Tour, { startStop, endStop }: TourTravel): [AccessPoint | null, AccessPoint | null] {
  const has = ({ stops }: AccessPoint, { id }: TravelStop) => stops.some((stop) => stop.id === id);
  const points = tour.accessPoints;
  if (tour.routeType === "round-trip") {
    const point = points.find((at) => has(at, startStop) && has(at, endStop)) ?? null;
    return [point, point];
  }
  if (isDirected(tour)) {
    return traverseEnds(points);
  }
  const start = points.find((at) => has(at, startStop) && points.some((to) => to !== at && has(to, endStop))) ?? null;
  return [start, points.find((at) => at !== start && has(at, endStop)) ?? null];
}

/** How one gets to a tour and home: by `travel`, the tour's own, else each on its own, as there may be only one of them. */
export function tourTrip(
  tour: Tour,
  day: TripDay,
  travel: TourTravel | null,
  walks: StopDistances | null = null,
): Record<Half, TripHalf> {
  const { out, back } = waysOf(tour, day, travel);
  const withWalk = (half: HalfWithoutWalk, direction: "from-stop" | "to-stop"): TripHalf => {
    const stop = half.travel?.stop ?? half.stop;
    const walk = stop && half.placeId !== null ? stopWalk(walks, half.placeId, stop.id, direction) : null;
    return { ...half, walk };
  };
  return { out: withWalk(out, "from-stop"), back: withWalk(back, "to-stop") };
}

function waysOf(tour: Tour, day: TripDay, travel: TourTravel | null): Record<Half, HalfWithoutWalk> {
  if (travel) {
    const [start, end] = travelEnds(tour, travel);
    return {
      out: {
        ...tripHalf("out", start, tour, day),
        travel: { stop: travel.startStop, leg: travel.out, others: travel.earlierOut },
      },
      back: {
        ...tripHalf("back", end, tour, day),
        travel: { stop: travel.endStop, leg: travel.back, others: travel.laterBack },
      },
    };
  }
  const [start, end] = traverseEnds(tour.accessPoints);
  return {
    out: tripHalf("out", start, tour, day),
    back: tripHalf("back", tour.routeType === "round-trip" ? start : end, tour, day),
  };
}

/** The places of a tour for its page, with the stop right at each, if any (`stops` by node ID), and the way home from it. */
export function tourWaypoints(tour: Tour, data: DayData, stops: Readonly<Record<number, TravelStop>>): Waypoint[] {
  const { travel, weather, avalanche, snow, links } = data;
  const profile = ACTIVITY_PROFILES[tour.activity];
  const positions = new Map([...tour.points, ...tour.accessPoints].map(({ id, position }) => [id, position]));
  return tourPlaces(tour, weather, profile, avalanche, snow, links).map((place) => {
    const stop = stops[place.id] ?? null;
    const position = positions.get(place.id);
    const home = travel && stop && position ? wayBack({ position, stops: [stop] }, travel, profile.travel) : null;
    return { ...place, stop, home };
  });
}

/** What is said of a start or end without travel times; null for one that has them. */
function remoteEnd({ name, remote }: Tour["accessPoints"][number], links: LinksData | null): RemoteEnd | null {
  return remote && { name, ...remote, website: remote.untimed && linkOf(stopKey(remote.untimed.id), links) };
}

function summary(
  tour: Tour,
  links: LinksData | null,
): Omit<TourSummary, "kind" | "leftOutBy" | "travel" | "weather" | "closures" | "firing" | "reports" | "moreReports"> {
  const [primary] = tour.sources;
  const sourced = <T>(value: T, method: Sourced<T>["method"]) => sourcedFrom(primary, value, method);
  const target = shownTarget(tour);
  const note = climbNote(tour);
  const stated = (value: number | null) => (value === null ? null : sourced(value, "stated"));
  return {
    id: tour.id,
    activity: tour.activity,
    ...shownTitle(tour),
    url: primary.url,
    site: siteOf(primary),
    source: primary.source,
    readAt: primary.fetchedAt,
    similar: similarTo(tour),
    approachUrl: tour.approachUrl,
    hasLine: tour.hasLine,
    remoteEnds: journeyEnds(tour).flatMap((end) => remoteEnd(end, links) ?? []),
    unknownEnd: unknownEnd(tour),
    grade: tour.grade && gradeOf(tour.grade, primary),
    ascentM: stated(tour.ascentM),
    descentM: stated(tour.descentM),
    distanceKm: stated(tour.distanceKm),
    skiStyles: skiStylesOf(tour, primary),
    climbNote: note && sourced(note, "calculated"),
    target: target && sourced({ name: target.name, elevationM: target.elevationM }, "calculated"),
    highestPointM:
      tour.highestPointM === null ? null : sourced(tour.highestPointM, TOUR_SOURCES[primary.source].highestPoint),
  };
}

const byTitle = (a: TourSummary, b: TourSummary) => a.title.localeCompare(b.title, "de") || a.id - b.id;

const SORT_KEYS: Record<Exclude<TourSort, "name">, (tour: TourSummary) => number | null> = {
  grade: (tour) => tour.grade?.value.rank ?? null,
  ascent: (tour) => tour.ascentM?.value ?? null,
  distance: (tour) => tour.distanceKm?.value ?? null,
  descent: (tour) => tour.descentM?.value ?? null,
  target: (tour) => tour.target?.value.elevationM ?? null,
  travel: (tour) => tour.travel?.minutes ?? null,
  // Best first.
  weather: (tour) => (tour.weather ? ratingRank(tour.weather.value.weather.rating) : null),
  conditions: (tour) => {
    const { conditions = null, snowCm = null } = tour.weather?.value ?? {};
    if (conditions) {
      return ratingRank(conditions.rating);
    }
    // Where nothing is rated, the most snow first.
    return snowCm === null ? null : -snowCm;
  },
};

/** A rating at least `min`; an unknown one passes only "any". */
function atLeast(rating: Rating | null, min: MinRating): boolean {
  if (min === "any") {
    return true;
  }
  return rating !== null && ratingRank(rating) <= ratingRank(min);
}

/** Whether the tour's conditions are at least `min`, or there is nothing to rate: a cross-country trail, or a winter hiking trail without a bulletin. */
function conditionsPass({ activity }: Tour, forecast: TourSummary["weather"], min: MinRating): boolean {
  const conditions = forecast?.value.conditions ?? null;
  const nothingToRate = forecast !== null && conditions === null && mayRateNothing(ACTIVITY_PROFILES[activity]);
  return nothingToRate || atLeast(conditions?.rating ?? null, min);
}

/** By `sort` in `order`; unknown values last either way, equal values by title. */
function sorter(sort: TourSort, order: SortOrder) {
  const sign = order === "desc" ? -1 : 1;
  if (sort === "name") {
    return (a: TourSummary, b: TourSummary) => sign * byTitle(a, b);
  }
  const key = SORT_KEYS[sort];
  return (a: TourSummary, b: TourSummary): number => {
    const ka = key(a);
    const kb = key(b);
    if (ka === kb) {
      return byTitle(a, b);
    }
    if (ka === null || kb === null) {
      return ka === null ? 1 : -1;
    }
    return sign * (ka - kb);
  };
}

/** How many of `tours` have every word of `text` in their names, whatever the filters say. */
export function countNamed(tours: readonly Tour[], text: string): number {
  const words = wordsOf(text);
  return tours.filter((tour) => mentions(tour, words)).length;
}

/**
 * The tours of `tours` (one activity) matching `search`, in no particular order. With `travel`,
 * each tour gets its travel that day, those without a stop at both ends or a connection are left out unless
 * the search wants them, and the travel limit applies to the rest. With `weather`, each tour gets its forecast and ratings for the
 * day, and the minimum weather and conditions apply. `reports` adds each tour's
 * reports, which change neither a rating nor the order; with `withReports` only tours that
 * have a recent one are listed. Tours that a closure blocks that day are left out unless `withClosed`. The tour the search names (`search.tour`) is there whatever the filters say, and
 * with `withLeftOut` so is every tour a search by name finds, each with the filters that leave it out.
 */
function matchingTours(
  tours: readonly Tour[],
  search: TourSearch,
  data: DayData,
  { withLeftOut, hidden }: Omit<ResultOptions, "favorites">,
): { tour: Tour; summary: TourSummary }[] {
  const { travel, weather, reports, closures, firing } = data;
  const ranks = gradeRanks(search);
  const words = wordsOf(search.text);
  const isNamed = words.length > 0;

  /** The filters on what is the same every day. */
  const leftOutAlways = (tour: Tour): LeftOutBy[] => [
    ...when("connection", !search.withoutConnection && !hasStops(tour)),
    ...when("grade", ranks !== null && !(tour.grade && ranks.has(tour.grade.rank))),
    ...when("barrierFree", !passesBarrierFree(tour, search)),
    ...when("skiStyle", !passesSkiStyle(tour, search)),
    ...when("ascent", !within(tour.ascentM, search.ascentM)),
    ...when("descent", !within(tour.descentM, search.descentM)),
    ...when("distance", !within(tour.distanceKm, search.distanceKm)),
    ...when("hidden", hidden?.has(tour.id) ?? false),
  ];
  const leftOutByRatings = (tour: Tour, forecast: TourSummary["weather"]): LeftOutBy[] =>
    // They apply only on days with a forecast.
    weather === null
      ? []
      : [
          ...when("weather", !atLeast(forecast?.value.weather.rating ?? null, search.minWeather)),
          ...when("conditions", !conditionsPass(tour, forecast, search.minConditions)),
        ];
  const leftOutByTravel = (tour: Tour, day: TourSummary["travel"]): LeftOutBy[] =>
    day === null
      ? when("connection", travel !== null && !search.withoutConnection && hasStops(tour))
      : when("travel", search.travelHours !== null && day.minutes > search.travelHours * 60);

  return tours.flatMap((tour) => {
    const isChosen = tour.id === search.tour;
    if (tour.activity !== search.activity || !(isChosen || mentions(tour, words))) {
      return [];
    }
    // A tour that isn't kept needs no further look: the forecast and the travel are the costly part.
    const isKept = isChosen || (withLeftOut && isNamed);
    const always = leftOutAlways(tour);
    if (!isKept && always.length > 0) {
      return [];
    }
    const recent = reportsOf(tour, reports);
    const byReports = when(
      "reports",
      // Only once there are reports: before the first run no tour would pass.
      search.withReports &&
        reports !== null &&
        !recent.reports?.value.some((report) => isRecent(report, reports.today)),
    );
    if (!isKept && byReports.length > 0) {
      return [];
    }
    const closed = closuresOf(tour, closures);
    const byClosures = when("closed", !search.withClosed && (closed?.value.some(blocksTour) ?? false));
    if (!isKept && byClosures.length > 0) {
      return [];
    }
    const forecast = weatherOf(tour, data);
    const byRatings = leftOutByRatings(tour, forecast);
    if (!isKept && byRatings.length > 0) {
      return [];
    }
    const day = travel && tourTravel(tour, travel, ACTIVITY_PROFILES[tour.activity].travel);
    const byTravel = leftOutByTravel(tour, day);
    if (!isKept && byTravel.length > 0) {
      return [];
    }
    return {
      tour,
      summary: {
        ...summary(tour, data.links),
        leftOutBy: isNamed ? [...byRatings, ...byTravel, ...always, ...byReports, ...byClosures] : [],
        travel: day,
        weather: forecast,
        closures: closed,
        firing: firingAt(tour, firing),
        ...recent,
      },
    };
  });
}

const when = (filter: LeftOutBy, isLeftOut: boolean): LeftOutBy[] => (isLeftOut ? [filter] : []);

export interface ResultOptions {
  /** Whether a search by name also has the tours the filters leave out, after the others. */
  withLeftOut: boolean;
  /** The visitor's favorites, listed first among those that fit and among the others. */
  favorites?: ReadonlySet<number>;
  /** The tours the visitor hides: left out like by a filter, so a search by name still has them. */
  hidden?: ReadonlySet<number>;
}

const fits = ({ leftOutBy }: TourSummary) => leftOutBy.length === 0;

/** The tours matching `search` for the map: all of them, each at its highest waypoint, with those the filters leave out in a search by name. */
export function tourMarkers(
  tours: readonly Tour[],
  search: TourSearch,
  data: DayData,
  { hidden }: Pick<ResultOptions, "hidden"> = {},
): TourMarker[] {
  return matchingTours(tours, search, data, { withLeftOut: true, hidden }).flatMap(({ tour, summary: found }) => {
    const { id, title, weather } = found;
    // Its summits, passes, huts, … come highest first (`loadTours`); some tours have none.
    const place = tour.points[0] ?? tour.accessPoints[0];
    return place
      ? {
          id,
          title,
          position: place.position,
          weather: weather?.value.weather.rating ?? null,
          conditions: weather?.value.conditions?.rating ?? null,
          fits: fits(found),
        }
      : [];
  });
}

/** One tour as the list has it, with all its variants, also when the filters leave it out; null when it isn't in `tours`. */
export function tourSummary(
  tours: readonly Tour[],
  id: number,
  search: TourSearch,
  data: DayData,
): TourWithRoutes | null {
  const tour = tours.filter((candidate) => candidate.id === id);
  const [match] = matchingTours(tour, { ...search, tour: id }, data, { withLeftOut: false });
  if (!match) {
    return null;
  }
  const own = match.tour;
  const group = inGroupOrder(tours.filter((other) => other === own || areVariants(own, other)));
  const moreRoutes = group
    .filter((other) => other !== own)
    .map((other) => ({ ...asRouteBeside(own, other), ...onDay(other, data) }));
  return { ...match.summary, moreRoutes, group: group.map((other) => other.id) };
}

/** What a variant or a stage is compared by on the day. */
function onDay(tour: Tour, data: DayData): Omit<Variant, keyof OtherRoute> {
  const { remoteEnds, unknownEnd: unknown } = summary(tour, data.links);
  const { travel } = data;
  const day = travel && tourTravel(tour, travel, ACTIVITY_PROFILES[tour.activity].travel);
  const forecast = weatherOf(tour, data);
  return {
    activity: tour.activity,
    remoteEnds,
    unknownEnd: unknown,
    travel: day && { minutes: day.minutes },
    weather: forecast && {
      ...forecast,
      value: { weather: forecast.value.weather, conditions: forecast.value.conditions, snowCm: forecast.value.snowCm },
    },
  };
}

/** One page of the tours matching `search`, sorted; with `withLeftOut` those a search by name finds outside the filters come last. */
export function filterTours(
  tours: readonly Tour[],
  search: TourSearch,
  data: DayData,
  { withLeftOut, favorites, hidden }: ResultOptions = { withLeftOut: false },
): TourResults {
  const matching = matchingTours(tours, { ...search, tour: null }, data, { withLeftOut, hidden });
  // Without travel times for the day, a list sorted by them is sorted by name.
  const sort = search.sort === "travel" && data.travel === null ? "name" : search.sort;
  const inOrder = sorter(sort, search.order);
  const isFavorite = ({ id }: TourSummary) => favorites?.has(id) ?? false;
  matching.sort(
    ({ summary: a }, { summary: b }) =>
      Number(fits(b)) - Number(fits(a)) || Number(isFavorite(b)) - Number(isFavorite(a)) || inOrder(a, b),
  );

  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // An old link can ask for a page past the end: show the last one.
  const page = Math.min(search.page, pages);
  const available = tours.filter((tour) => tour.activity === search.activity);
  const hiddenHere = available.filter(({ id }) => hidden?.has(id));
  return {
    total,
    available: available.length - hiddenHere.length,
    hidden: hiddenHere
      .map((tour) => ({ id: tour.id, ...shownTitle(tour) }))
      .sort((a, b) => a.title.localeCompare(b.title, "de")),
    page,
    pages,
    tours: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ summary }) => summary),
  };
}
