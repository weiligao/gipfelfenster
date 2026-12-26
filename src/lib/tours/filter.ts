import { ACTIVITY_PROFILES } from "../activities";
import { distanceKm, lonLatToLv95 } from "../geo";
import type { Sourced } from "../sourced";
import { ratingRank, type Rating } from "../ratings";
import { PAGE_SIZE, type MinRating, type Range, type SortOrder, type TourSearch, type TourSort } from "../tour-search";
import { tourTravel, type TravelDay } from "../travel/tour-day";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { isRecent, shownReports, type RecentReports } from "../reports/recent";
import { tourWeather, type WeatherDay } from "../weather/tour";
import { REPORT_SOURCE, TOUR_SOURCES, WEATHER_SOURCE } from "./sources";
import { passesCheck, sharedTargets } from "./data-check";
import { tourKind, unknownEnd } from "./kind";
import type { Tour, TourSourceLink } from "./loaded";
import { mayNeedSacLogin, sacTarget } from "./sac";
import type { OtherRoute, TourMarker, TourPage, TourResults, TourSummary } from "./summary";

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

function weatherOf(
  tour: Tour,
  weather: WeatherDay | null,
  avalanche: AvalancheDay | null,
  snow: MeasuredSnow | null,
): TourSummary["weather"] {
  const value = weather && tourWeather(tour, weather, ACTIVITY_PROFILES[tour.activity], avalanche, snow);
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

/** What is known for the day searched, beside the tours; each null when there is none for it. */
export interface DayData {
  travel: TravelDay | null;
  weather: WeatherDay | null;
  avalanche: AvalancheDay | null;
  /** The snow measured near each waypoint; it doesn't change a rating. */
  snow: MeasuredSnow | null;
  reports: ReportsToday | null;
}

function reportsOf(tour: Tour, reports: ReportsToday | null): TourSummary["reports"] {
  if (!reports) {
    return null;
  }
  // Reports are Camptocamp outings: they belong to the tour's Camptocamp entries, also when another
  // source's is the one shown.
  const camptocamp = [...tour.sources.map((link) => ({ ...link, id: tour.id })), ...tour.alsoAt].filter(
    ({ source }) => source === "camptocamp",
  );
  const [page] = camptocamp;
  const value =
    page &&
    shownReports(
      reports.data,
      camptocamp.map(({ id }) => id),
      reports.today,
    );
  if (!value) {
    return null;
  }
  return {
    value,
    source: { name: REPORT_SOURCE.name, url: page.url },
    license: REPORT_SOURCE.license,
    asOf: reports.asOf,
    method: "stated",
  };
}

function sourcedFrom<T>(link: TourSourceLink, value: T, method: Sourced<T>["method"]): Sourced<T> {
  const { name, license } = TOUR_SOURCES[link.source];
  return { value, source: { name, url: link.url }, license, asOf: link.fetchedAt, method };
}

/** swisstopo's map with its routes of an activity, at the tour's highest waypoint: free, unlike the SAC's pages. */
function swisstopoMap({ activity, points }: Tour): TourPage[] {
  const layer = SWISSTOPO_LAYERS[activity];
  if (!layer || !points[0]) {
    return [];
  }
  const center = lonLatToLv95(points[0].position).map(Math.round).join(",");
  const url = `https://map.geo.admin.ch/#/map?lang=de&center=${center}&z=7&bgLayer=ch.swisstopo.pixelkarte-farbe&layers=${layer}`;
  return [{ site: "swisstopo", url, title: null, grade: null, login: false }];
}
const SWISSTOPO_LAYERS: Partial<Record<Tour["activity"], string>> = {
  skitouring: "ch.swisstopo-karto.skitouren",
  snowshoeing: "ch.swisstopo-karto.schneeschuhrouten",
};

function pagesOf(tour: Tour): TourPage[] {
  const pageOf = ({ source, url }: TourSourceLink) => ({
    site: TOUR_SOURCES[source].site,
    url,
    login: mayNeedSacLogin(url),
  });
  // Both directions of a SchweizMobil route have one page.
  const own = new Set(tour.sources.map(({ url }) => url));
  return [
    ...tour.sources.map((link) => ({ ...pageOf(link), title: null, grade: null })),
    ...(tour.sources.some(({ source }) => source === "swisstopo") ? swisstopoMap(tour) : []),
    ...tour.alsoAt
      .filter(({ url }) => !own.has(url))
      .map((link) => ({
        ...pageOf(link),
        title: link.title,
        grade:
          link.gradeLabel === null || link.gradeLabel === tour.grade?.label
            ? null
            : sourcedFrom(link, link.gradeLabel, "parsed"),
      })),
  ];
}

/** The most other routes listed with a tour; no target had more in December 2026. */
const MAX_OTHER_ROUTES = 6;

/** The SAC's other routes to the tour's target. */
function otherRoutes(tour: Tour, tours: readonly Tour[]): OtherRoute[] {
  const target = sacTarget(tour.sources[0].url);
  if (target === null) {
    return [];
  }
  const start = tour.accessPoints[0]?.position;
  const away = ({ accessPoints: [first] }: Tour) =>
    start && first ? distanceKm(start, first.position) : Number.MAX_VALUE;
  return tours
    .filter(
      (other) => other.id !== tour.id && other.activity === tour.activity && sacTarget(other.sources[0].url) === target,
    )
    .sort((a, b) => away(a) - away(b) || a.id - b.id)
    .slice(0, MAX_OTHER_ROUTES)
    .map((other) => {
      const { title, ascentM, descentM, grade } = summary(other);
      return {
        id: other.id,
        // "Target: route"; the target is the same.
        title: title.slice(title.indexOf(": ") + 2),
        ascentM,
        descentM,
        grade: grade && { ...grade, value: grade.value.label },
      };
    });
}

type Matching = Omit<TourSummary, "moreRoutes">;

const complete = (tour: Tour, matching: Matching, tours: readonly Tour[]): TourSummary => ({
  ...matching,
  moreRoutes: otherRoutes(tour, tours),
});

function summary(tour: Tour): Omit<Matching, "kind" | "travel" | "weather" | "reports"> {
  const [primary] = tour.sources;
  const sourced = <T>(value: T, method: Sourced<T>["method"]) => sourcedFrom(primary, value, method);
  const climb = (value: number | null) => (value === null ? null : sourced(value, "stated"));
  return {
    id: tour.id,
    activity: tour.activity,
    title: tour.title,
    url: primary.url,
    site: TOUR_SOURCES[primary.source].site,
    sources: pagesOf(tour),
    routeType: tour.routeType,
    days: tour.days,
    remoteEnds: tour.accessPoints.flatMap(({ name, remote }) => (remote ? [{ name, stopM: remote.stopM }] : [])),
    unknownEnd: unknownEnd(tour),
    grade:
      tour.grade &&
      sourced({ label: tour.grade.label, original: tour.grade.original, rank: tour.grade.rank }, "parsed"),
    ascentM: climb(tour.ascentM),
    descentM: climb(tour.descentM),
    highestPointM:
      tour.highestPointM === null ? null : sourced(tour.highestPointM, TOUR_SOURCES[primary.source].highestPoint),
  };
}

const byTitle = (a: Matching, b: Matching) => a.title.localeCompare(b.title, "de") || a.id - b.id;

const SORT_KEYS: Record<Exclude<TourSort, "name">, (tour: Matching) => number | null> = {
  // Round trips first.
  type: (tour) => (tour.routeType === "traverse" ? 1 : 0),
  grade: (tour) => tour.grade?.value.rank ?? null,
  ascent: (tour) => tour.ascentM?.value ?? null,
  descent: (tour) => tour.descentM?.value ?? null,
  highest: (tour) => tour.highestPointM?.value ?? null,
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

/** By `sort` in `order`; unknown values last either way, equal values by title. */
function sorter(sort: TourSort, order: SortOrder) {
  const sign = order === "desc" ? -1 : 1;
  if (sort === "name") {
    return (a: Matching, b: Matching) => sign * byTitle(a, b);
  }
  const key = SORT_KEYS[sort];
  return (a: Matching, b: Matching): number => {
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

/**
 * The tours of `tours` (one activity) matching `search`, in no particular order. With `travel`,
 * each tour gets its travel that day, which with its ends makes its kind (`tourKind`), and the travel
 * limit applies to those with a connection. With `weather`, each tour gets its forecast and ratings for the
 * day, and the minimum weather and conditions apply. `reports` adds each tour's
 * reports, which change neither a rating nor the order; with `withReports` only tours that
 * have a recent one are listed. The tour the search names (`search.tour`) is there whatever the filters say.
 */
function matchingTours(
  tours: readonly Tour[],
  search: TourSearch,
  { travel, weather, avalanche, snow, reports }: DayData,
): { tour: Tour; summary: Matching }[] {
  const ranks = new Set(search.grades.flatMap((grade) => grade.ranks));
  const types = new Set(search.routeTypes);
  const days = new Set(search.days);
  const shared = sharedTargets(tours, search.activity);
  const matching: { tour: Tour; summary: Matching }[] = [];
  for (const tour of tours) {
    if (tour.activity !== search.activity) {
      continue;
    }
    const chosen = tour.id === search.tour;
    if (
      !chosen &&
      ((types.size > 0 && !types.has(tour.routeType)) ||
        (days.size > 0 && !tour.days.some((count) => days.has(count))) ||
        ((ranks.size > 0 || search.unknownGrade) && !(tour.grade ? ranks.has(tour.grade.rank) : search.unknownGrade)) ||
        !passesCheck(tour, search.checks, search.sources, shared) ||
        !within(tour.ascentM, search.ascentM))
    ) {
      continue;
    }
    const recent = reportsOf(tour, reports);
    // Only once there are reports: before the first run no tour would pass.
    if (
      !chosen &&
      search.withReports &&
      reports !== null &&
      !recent?.value.some((report) => isRecent(report, reports.today))
    ) {
      continue;
    }
    // Weather limits apply only on days with a forecast.
    const forecast = weatherOf(tour, weather, avalanche, snow);
    if (
      !chosen &&
      weather !== null &&
      (!atLeast(forecast?.value.weather.rating ?? null, search.minWeather) ||
        !atLeast(forecast?.value.conditions?.rating ?? null, search.minConditions))
    ) {
      continue;
    }
    const day = travel && tourTravel(tour, travel, ACTIVITY_PROFILES[tour.activity].travel);
    const kind = tourKind(tour, travel === null || day !== null);
    const near = day === null || search.travelHours === null || day.minutes <= search.travelHours * 60;
    if (chosen || (near && (search.kinds.length === 0 || search.kinds.includes(kind)))) {
      matching.push({ tour, summary: { ...summary(tour), kind, travel: day, weather: forecast, reports: recent } });
    }
  }
  return matching;
}

/** The tours matching `search` for the map: all of them, each at its highest waypoint. */
export function tourMarkers(tours: readonly Tour[], search: TourSearch, data: DayData): TourMarker[] {
  return matchingTours(tours, search, data).flatMap(({ tour, summary: { id, title, weather } }) => {
    // Its summits, passes, huts, … come highest first (`loadTours`); some tours have none.
    const place = tour.points[0] ?? tour.accessPoints[0];
    return place
      ? {
          id,
          title,
          position: place.position,
          weather: weather?.value.weather.rating ?? null,
          conditions: weather?.value.conditions?.rating ?? null,
        }
      : [];
  });
}

/** One tour as the list has it, also when the filters leave it out; null when it isn't in `tours`. */
export function tourSummary(tours: readonly Tour[], id: number, search: TourSearch, data: DayData): TourSummary | null {
  const tour = tours.filter((candidate) => candidate.id === id);
  const [match] = matchingTours(tour, { ...search, tour: id }, data);
  return match ? complete(match.tour, match.summary, tours) : null;
}

/** One page of the tours matching `search`, sorted. */
export function filterTours(tours: readonly Tour[], search: TourSearch, data: DayData): TourResults {
  const matching = matchingTours(tours, { ...search, tour: null }, data);
  // Without travel times for the day, a list sorted by them is sorted by name.
  const sort = search.sort === "travel" && data.travel === null ? "name" : search.sort;
  const inOrder = sorter(sort, search.order);
  matching.sort((a, b) => inOrder(a.summary, b.summary));

  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // An old link can ask for a page past the end: show the last one.
  const page = Math.min(search.page, pages);
  return {
    dayChoices: [...new Set(tours.flatMap((tour) => tour.days))].sort((a, b) => a - b),
    total,
    available: tours.filter((tour) => tour.activity === search.activity).length,
    page,
    pages,
    tours: matching
      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      .map((match) => complete(match.tour, match.summary, tours)),
  };
}
