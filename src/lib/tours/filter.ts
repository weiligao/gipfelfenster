import { ACTIVITY_PROFILES } from "../activities";
import type { Sourced } from "../sourced";
import { ratingRank, type Rating } from "../ratings";
import { PAGE_SIZE, type MinRating, type Range, type SortOrder, type TourSearch, type TourSort } from "../tour-search";
import { tourTravel, type TravelDay } from "../travel/tour-day";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { recentReports, type RecentReports } from "../reports/recent";
import { tourWeather, type WeatherDay } from "../weather/tour";
import { REPORT_SOURCE, TOUR_SOURCES, WEATHER_SOURCE } from "./sources";
import type { Tour, TourSourceLink } from "./loaded";
import type { TourMarker, TourResults, TourSummary } from "./summary";

/**
 * Filtering, sorting and paging of the day tours, in memory: the server loads (and
 * caches) every tour of an activity once, so a search costs no database read.
 */

/** `value` within `range` (null ends open); an unknown value passes unless hidden. */
function within(value: number | null, range: Range, hideUnknown: boolean): boolean {
  if (value === null) {
    return !hideUnknown;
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
  // Reports are Camptocamp outings, linked from the tour's Camptocamp page.
  const camptocamp = tour.sources.find(({ source }) => source === "camptocamp");
  if (!camptocamp) {
    return null;
  }
  return {
    value: recentReports(reports.data, tour.id, reports.today),
    source: { name: REPORT_SOURCE.name, url: camptocamp.url },
    license: REPORT_SOURCE.license,
    asOf: reports.asOf,
    method: "stated",
  };
}

function sourcedFrom<T>(link: TourSourceLink, value: T, method: Sourced<T>["method"]): Sourced<T> {
  const { name, license } = TOUR_SOURCES[link.source];
  return { value, source: { name, url: link.url }, license, asOf: link.fetchedAt, method };
}

function summary(tour: Tour): Omit<TourSummary, "travel" | "weather" | "reports"> {
  const [primary] = tour.sources;
  const sourced = <T>(value: T, method: Sourced<T>["method"]) => sourcedFrom(primary, value, method);
  const climb = (value: number | null) => (value === null ? null : sourced(value, tour.climbMethod));
  return {
    id: tour.id,
    activity: tour.activity,
    title: tour.title,
    url: primary.url,
    site: TOUR_SOURCES[primary.source].site,
    alsoAt: tour.alsoAt.map((link) => ({
      title: link.title,
      url: link.url,
      site: TOUR_SOURCES[link.source].site,
      grade:
        link.gradeLabel === null || link.gradeLabel === tour.grade?.label
          ? null
          : sourcedFrom(link, link.gradeLabel, "parsed"),
    })),
    routeType: tour.routeType,
    grade:
      tour.grade &&
      sourced({ label: tour.grade.label, original: tour.grade.original, rank: tour.grade.rank }, "parsed"),
    ascentM: climb(tour.ascentM),
    descentM: climb(tour.descentM),
    highestPointM:
      tour.highestPointM === null ? null : sourced(tour.highestPointM, TOUR_SOURCES[primary.source].highestPoint),
  };
}

const byTitle = (a: TourSummary, b: TourSummary) => a.title.localeCompare(b.title, "de") || a.id - b.id;

const SORT_KEYS: Record<Exclude<TourSort, "name">, (tour: TourSummary) => number | null> = {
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

/** A rating at least `min`; an unknown one passes unless hidden. */
function atLeast(rating: Rating | null, min: MinRating, hideUnknown: boolean): boolean {
  if (min === "any") {
    return true;
  }
  if (rating === null) {
    return !hideUnknown;
  }
  return ratingRank(rating) <= ratingRank(min);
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

/**
 * The tours of `tours` (one activity) matching `search`, in no particular order. With `travel`,
 * each tour gets its travel that day, tours without a way there and back drop out, and
 * the travel limit applies. With `weather`, each tour gets its forecast and ratings for the
 * day, and the minimum weather and conditions apply. `reports` adds each tour's recent
 * reports, which change neither a rating nor the order; with `withReports` only tours that
 * have one are listed.
 */
function matchingTours(
  tours: readonly Tour[],
  search: TourSearch,
  { travel, weather, avalanche, snow, reports }: DayData,
): { tour: Tour; summary: TourSummary }[] {
  const ranks = new Set(search.grades.flatMap((grade) => grade.ranks));
  const types = new Set(search.routeTypes);
  const matching: { tour: Tour; summary: TourSummary }[] = [];
  for (const tour of tours) {
    if (
      tour.activity !== search.activity ||
      (types.size > 0 && !types.has(tour.routeType)) ||
      (ranks.size > 0 && (tour.grade ? !ranks.has(tour.grade.rank) : search.hideUnknown)) ||
      !within(tour.ascentM, search.ascentM, search.hideUnknown)
    ) {
      continue;
    }
    const recent = reportsOf(tour, reports);
    // Only once there are reports: before the first run no tour would pass.
    if (search.withReports && reports !== null && !recent?.value.length) {
      continue;
    }
    // Weather limits apply only on days with a forecast.
    const forecast = weatherOf(tour, weather, avalanche, snow);
    if (
      weather !== null &&
      (!atLeast(forecast?.value.weather.rating ?? null, search.minWeather, search.hideUnknown) ||
        !atLeast(forecast?.value.conditions?.rating ?? null, search.minConditions, search.hideUnknown))
    ) {
      continue;
    }
    if (travel === null) {
      matching.push({ tour, summary: { ...summary(tour), travel: null, weather: forecast, reports: recent } });
      continue;
    }
    const day = tourTravel(tour, travel, ACTIVITY_PROFILES[tour.activity].travel);
    if (day === null || (search.travelHours !== null && day.minutes > search.travelHours * 60)) {
      continue;
    }
    matching.push({ tour, summary: { ...summary(tour), travel: day, weather: forecast, reports: recent } });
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

/** One tour as the list has it, or null when it isn't in `tours` or doesn't match `search`. */
export function tourSummary(tours: readonly Tour[], id: number, search: TourSearch, data: DayData): TourSummary | null {
  const tour = tours.filter((candidate) => candidate.id === id);
  return matchingTours(tour, search, data)[0]?.summary ?? null;
}

/** One page of the tours matching `search`, sorted. */
export function filterTours(tours: readonly Tour[], search: TourSearch, data: DayData): TourResults {
  const matching = matchingTours(tours, search, data).map((match) => match.summary);
  // Without travel times for the day, a list sorted by them is sorted by name.
  const sort = search.sort === "travel" && data.travel === null ? "name" : search.sort;
  matching.sort(sorter(sort, search.order));

  const total = matching.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // An old link can ask for a page past the end: show the last one.
  const page = Math.min(search.page, pages);
  return {
    total,
    available: tours.filter((tour) => tour.activity === search.activity).length,
    page,
    pages,
    tours: matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
  };
}
