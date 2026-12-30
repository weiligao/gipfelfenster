import { ACTIVITY_PROFILES, ratesOnlyAvalanche } from "../activities";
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
import { wayBack, wayThere, tourTravel, type TravelDay } from "../travel/tour-day";
import { closuresOn, type TrailClosures } from "../notices/closures";
import { firingOn, type FiringNotices } from "../notices/firing";
import { wildlifeOn, type TourWildlife, type WildlifeNotices } from "../notices/wildlife";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { hasMoreReports, isRecent, shownReports, type RecentReports } from "../reports/recent";
import { stopKey } from "../places/links";
import { linkOf, tourWeather, type LinksData, type WeatherDay } from "../weather/tour";
import {
  CLOSURE_SOURCE,
  FIRING_SOURCE,
  REPORT_SOURCE,
  siteOf,
  TOUR_SOURCES,
  WEATHER_SOURCE,
  WILDLIFE_SOURCE,
} from "./sources";
import { stopEnds, unknownEnd } from "./ends";
import { passesCheck } from "./data-check";
import { journeyEnds } from "./journey-ends";
import type { StatedValues } from "./imported";
import type { Tour, TourSourceLink } from "./loaded";
import {
  type OtherRoute,
  type LeftOutBy,
  type RemoteEnd,
  type SimilarTour,
  type TourMarker,
  type TourResults,
  type CombinedTour,
  type TourStages,
  type TripHalf,
  type Variant,
  type TourSummary,
  type TourWithRoutes,
} from "./summary";
import { climbNote } from "./climb-from";
import { chosenStages, combine, gapBetween, total, type StageRef } from "./combined";
import { connections, openConnections, seriesOf, type Connection, type Series } from "./stages";
import { inGroupOrder } from "./variant-group";
import { shownTitle } from "./titles";
import { areVariants, shownTarget, toursWithVariants } from "./variants";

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

function weatherOf(
  tour: Tour,
  { weather, avalanche, snow, links }: Pick<DayData, "weather" | "avalanche" | "snow" | "links">,
): TourSummary["weather"] {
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
  if (!closures || ACTIVITY_PROFILES[tour.activity].closuresOn.length === 0) {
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

/** Its source's times and length, for the tour's own page only: the list, the filters and the ratings don't use them. */
export function statedValues({ sources: [primary] }: Tour, stated: StatedValues): Sourced<StatedValues> {
  return sourcedFrom(primary, stated, "stated");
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

/** The tour's variants, or a climb's others at the same place, in the order of their numbers. */
function otherRoutes(tour: Tour, tours: readonly Tour[]): OtherRoute[] {
  return inGroupOrder(tours.filter((other) => areVariants(tour, other))).map((other) => asRouteBeside(tour, other));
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

/** The tours right before and after one, those next to it in its signposted routes with their variants. */
export function tourStages(tour: Tour, tours: readonly Tour[]): TourStages {
  const series = seriesAround(tour, tours);
  return { connections: besideSeries(connections(tour, tours), series), series };
}

/** The connections without the stages, and their variants, that `series` already lists on that side. */
function besideSeries(found: readonly Connection[], series: TourStages["series"]): TourStages["connections"] {
  const listed = (side: "previous" | "next") =>
    new Set(series.flatMap(({ [side]: stage }) => (stage ? [stage.route, ...stage.variants].map(({ id }) => id) : [])));
  const [previous, next] = [listed("previous"), listed("next")];
  return found
    .map((connection) => ({
      ...connection,
      tours: connection.tours.filter(
        ({ id }) =>
          !(connection.relation === "before" && previous.has(id)) && !(connection.relation === "after" && next.has(id)),
      ),
    }))
    .filter(({ tours }) => tours.length > 0)
    .map(asRoutes);
}

function asRoutes({ relation, place, tours }: Connection): TourStages["connections"][number] {
  return { relation, place, routes: tours.map(asRoute) };
}

function seriesAround(tour: Tour, tours: readonly Tour[]): TourStages["series"] {
  const beside = (stage: Series["stages"][number] | undefined) =>
    stage ? { route: asRoute(stage.tour), variants: otherRoutes(stage.tour, tours) } : null;
  return seriesOf(tour, tours).map(({ name, stages }) => {
    const own = stages.find((stage) => stage.tour.id === tour.id)?.number ?? 0;
    return {
      name,
      previous: beside(stages.findLast(({ number }) => number < own)),
      next: beside(stages.find(({ number }) => number > own)),
      stages: stages.map((stage) => ({ id: stage.tour.id, number: stage.number, title: stage.title })),
    };
  });
}

type Half = "out" | "back";

/** The journey to where a tour starts, or home from where it ends. */
function tripHalf(half: Half, end: Tour["accessPoints"][number] | null, tour: Tour, day: CombinedDay): TripHalf {
  const { travel: rules } = ACTIVITY_PROFILES[tour.activity];
  const travel = day.data.travel;
  const found =
    half === "out" ? travel && end && wayThere(end.stops, travel, rules) : travel && end && wayBack(end, travel, rules);
  return {
    date: day.date,
    travel: found,
    stop: end?.stops[0] ?? null,
    remote: end && remoteEnd(end, day.data.links),
    page: { url: tour.sources[0].url, site: siteOf(tour.sources[0]) },
    isKnown: end !== null,
    hasTimes: travel !== null,
  };
}

export interface CombinedDay {
  /** YYYY-MM-DD. */
  date: string;
  data: DayData;
}

/** How one gets to a tour and home, each on its own: for a tour that has only one of them. */
export function tourTrip(tour: Tour, day: CombinedDay): Record<Half, TripHalf> {
  const [use] = combine([tour]);
  return {
    out: tripHalf("out", use?.start ?? null, tour, day),
    back: tripHalf("back", use?.end ?? null, tour, day),
  };
}

/**
 * The tours of `refs` one after another. Those not in `tours` are left out; null when none is left. `days` has what is
 * known for each day, the first first.
 */
export function combinedTour(
  refs: readonly StageRef[],
  tours: readonly Tour[],
  days: readonly CombinedDay[],
): CombinedTour | null {
  const chosen = chosenStages(refs, tours).flatMap((stage) => {
    const on = days[stage.day];
    return on ? [{ ...stage, on }] : [];
  });
  const [first, last] = [chosen[0], chosen.at(-1)];
  if (!first || !last) {
    return null;
  }
  const uses = combine(chosen.map(({ tour }) => tour));
  const [before, after] = [seriesAround(first.tour, tours), seriesAround(last.tour, tours)];
  const series = [
    ...before.map((each) => ({ ...each, next: null, stages: [] })),
    ...after.map((each) => ({ ...each, previous: null, stages: [] })),
  ].filter(({ previous, next }) => previous !== null || next !== null);
  return {
    refs: chosen.map(({ ref }) => ref),
    stages: chosen.map(({ tour, day, on }, i) => {
      const [use, previous] = [uses[i], uses[i - 1]];
      return {
        tour: {
          ...summary(tour, on.data.links),
          weather: weatherOf(tour, on.data),
          closures: closuresOf(tour, on.data.closures),
          firing: firingAt(tour, on.data.firing),
        },
        day,
        date: on.date,
        way: use?.way ?? "whole",
        ascentM: use?.ascentM ?? null,
        descentM: use?.descentM ?? null,
        withWeather: on.data.weather !== null,
        gap: previous && use ? gapBetween(previous, use) : null,
        variants: otherRoutes(tour, tours),
      };
    }),
    ascentM: total(uses.map((use) => use.ascentM)),
    descentM: total(uses.map((use) => use.descentM)),
    out: tripHalf("out", uses[0]?.start ?? null, first.tour, first.on),
    back: tripHalf("back", uses.at(-1)?.end ?? null, last.tour, last.on),
    open: {
      connections: besideSeries(openConnections(first.tour, last.tour, uses, tours), series),
      series,
    },
  };
}

/** What is said of a start or end without travel times; null for one that has them. */
function remoteEnd({ name, remote }: Tour["accessPoints"][number], links: LinksData | null): RemoteEnd | null {
  return remote && { name, ...remote, website: remote.untimed && linkOf(stopKey(remote.untimed.id), links) };
}

function summary(
  tour: Tour,
  links: LinksData | null,
): Omit<
  TourSummary,
  "kind" | "leftOutBy" | "travel" | "noConnection" | "weather" | "closures" | "firing" | "reports" | "moreReports"
> {
  const [primary] = tour.sources;
  const sourced = <T>(value: T, method: Sourced<T>["method"]) => sourcedFrom(primary, value, method);
  const target = shownTarget(tour);
  const note = climbNote(tour);
  const climb = (value: number | null) => (value === null ? null : sourced(value, "stated"));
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
    grade:
      tour.grade &&
      sourced({ label: tour.grade.label, original: tour.grade.original, rank: tour.grade.rank }, "parsed"),
    ascentM: climb(tour.ascentM),
    descentM: climb(tour.descentM),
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
  descent: (tour) => tour.descentM?.value ?? null,
  target: (tour) => tour.target?.value.elevationM ?? null,
  travel: (tour) => tour.travel?.minutes ?? null,
  // Best first.
  weather: (tour) => (tour.weather ? ratingRank(tour.weather.value.weather.rating) : null),
  conditions: (tour) => {
    const conditions = tour.weather?.value.conditions;
    return conditions ? ratingRank(conditions.rating) : null;
  },
};

/** A rating at least `min`; an unknown one passes only "any". */
function atLeast(rating: Rating | null, min: MinRating): boolean {
  if (min === "any") {
    return true;
  }
  return rating !== null && ratingRank(rating) <= ratingRank(min);
}

/** Whether the tour's conditions are at least `min`, or there is nothing to rate: a winter hiking trail without a bulletin. */
function conditionsPass({ activity }: Tour, forecast: TourSummary["weather"], min: MinRating): boolean {
  const conditions = forecast?.value.conditions ?? null;
  const nothingToRate = forecast !== null && conditions === null && ratesOnlyAvalanche(ACTIVITY_PROFILES[activity]);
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
 * each tour gets its travel that day, those with stops but no connection are left out unless
 * the search wants them, and the travel limit applies to the rest. With `weather`, each tour gets its forecast and ratings for the
 * day, and the minimum weather and conditions apply. `reports` adds each tour's
 * reports, which change neither a rating nor the order; with `withReports` only tours that
 * have a recent one are listed. The tour the search names (`search.tour`) is there whatever the filters say, and
 * with `withLeftOut` so is every tour a search by name finds, each with the filters that leave it out.
 */
function matchingTours(
  tours: readonly Tour[],
  search: TourSearch,
  data: DayData,
  { withLeftOut }: { withLeftOut: boolean },
): { tour: Tour; summary: TourSummary }[] {
  const { travel, weather, reports, closures, firing } = data;
  const ranks = gradeRanks(search);
  const words = wordsOf(search.text);
  const isNamed = words.length > 0;
  const stops = new Set(search.stops);
  const withVariants = search.checks.includes("variants")
    ? toursWithVariants(tours, search.activity)
    : new Set<number>();

  /** The filters on what is the same every day. */
  const leftOutAlways = (tour: Tour): LeftOutBy[] => [
    ...when("stops", stops.size > 0 && !stops.has(stopEnds(tour))),
    ...when("grade", ranks !== null && !(tour.grade && ranks.has(tour.grade.rank))),
    ...when("ascent", !within(tour.ascentM, search.ascentM)),
    ...when("descent", !within(tour.descentM, search.descentM)),
    ...when("check", !passesCheck(tour, search.checks, search.sources, withVariants)),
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
      ? when("connection", travel !== null && !search.withoutConnection && stopEnds(tour) === "both")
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
        leftOutBy: isNamed ? [...byRatings, ...byTravel, ...always, ...byReports] : [],
        travel: day,
        noConnection: null,
        weather: forecast,
        closures: closuresOf(tour, closures),
        firing: firingAt(tour, firing),
        ...recent,
      },
    };
  });
}

const when = (filter: LeftOutBy, isLeftOut: boolean): LeftOutBy[] => (isLeftOut ? [filter] : []);

const fits = ({ leftOutBy }: TourSummary) => leftOutBy.length === 0;

/** The tour with the ways there and back each on its own, if only a connection is missing: for the tours shown, not for all. */
function withWays({ tour, summary }: { tour: Tour; summary: TourSummary }, data: DayData): TourSummary {
  if (!data.travel || summary.travel || stopEnds(tour) !== "both") {
    return summary;
  }
  return { ...summary, noConnection: tourTrip(tour, { date: data.travel.date, data }) };
}

/** The tours matching `search` for the map: all of them, each at its highest waypoint, with those the filters leave out in a search by name. */
export function tourMarkers(tours: readonly Tour[], search: TourSearch, data: DayData): TourMarker[] {
  return matchingTours(tours, search, data, { withLeftOut: true }).flatMap(({ tour, summary: found }) => {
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
  return { ...withWays(match, data), moreRoutes, group: group.map((other) => other.id) };
}

/** What a variant is compared by on the day. */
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
      value: { weather: forecast.value.weather, conditions: forecast.value.conditions },
    },
  };
}

/** One page of the tours matching `search`, sorted; with `withLeftOut` those a search by name finds outside the filters come last. */
export function filterTours(
  tours: readonly Tour[],
  search: TourSearch,
  data: DayData,
  options = { withLeftOut: false },
): TourResults {
  const matching = matchingTours(tours, { ...search, tour: null }, data, options);
  // Without travel times for the day, a list sorted by them is sorted by name.
  const sort = search.sort === "travel" && data.travel === null ? "name" : search.sort;
  const inOrder = sorter(sort, search.order);
  matching.sort((a, b) => Number(fits(b.summary)) - Number(fits(a.summary)) || inOrder(a.summary, b.summary));

  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // An old link can ask for a page past the end: show the last one.
  const page = Math.min(search.page, pages);
  return {
    total,
    available: tours.filter((tour) => tour.activity === search.activity).length,
    page,
    pages,
    tours: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((match) => withWays(match, data)),
  };
}
