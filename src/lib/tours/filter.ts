import { ACTIVITY_PROFILES } from "../activities";
import type { LonLat } from "../geo";
import type { Sourced } from "../sourced";
import { ratingRank, type Rating } from "../ratings";
import { PAGE_SIZE, type MinRating, type Range, type SortOrder, type TourSearch, type TourSort } from "../tour-search";
import type { TravelStop } from "../travel/stop";
import { tourTravel, type TravelDay } from "../travel/tour-day";
import type { ForecastPage } from "../weather/day";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { recentReports, type RecentReports } from "../reports/recent";
import { tourWeather, type WeatherDay } from "../weather/tour";
import { REPORT_SOURCE, TOUR_SOURCES, WEATHER_SOURCE, type TourSource } from "./sources";
import type { RouteType, TourActivity } from "./tour";
import type { TourResults, TourSummary } from "./summary";

/**
 * Filtering, sorting and paging of the day tours, in memory: the server loads (and
 * caches) every tour of an activity once, so a search costs no database read.
 */

export interface TourSourceLink {
  source: TourSource;
  url: string;
  fetchedAt: string;
}

/** One day tour as the server loads it: plain values, so it can be cached as JSON. */
export interface Tour {
  id: number;
  activity: TourActivity;
  title: string;
  /**
   * Where it comes from, the primary source first: its values are the ones shown. Each with
   * the tour's page there and when the record was read (ISO).
   */
  sources: [TourSourceLink, ...TourSourceLink[]];
  routeType: RouteType;
  grade: { label: string; original: string; rank: number } | null;
  ascentM: number | null;
  descentM: number | null;
  highestPointM: number | null;
  /** The aspects of its slopes (N, NE, …), as the source states them; empty when unknown. */
  aspects: string[];
  /** The node IDs of its access points and points in the order one does the tour; null when not known. */
  waypointOrder: number[] | null;
  /**
   * Where it starts or ends, each with the stops near it and, if MeteoSwiss has one, its
   * local forecast page: its own, or its locality's.
   */
  accessPoints: {
    id: number;
    name: string;
    elevationM: number | null;
    position: LonLat;
    forecastPage: ForecastPage | null;
    stops: TravelStop[];
  }[];
  /** Its summits, passes, huts, crags and waterfalls, where the weather is checked too. */
  points: {
    id: number;
    kind: "summit" | "pass" | "hut" | "crag" | "waterfall";
    name: string;
    elevationM: number | null;
    /** Only the waypoint's own: a village's forecast would be for the valley. */
    forecastPage: ForecastPage | null;
  }[];
}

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
export interface ReportsToday {
  data: RecentReports;
  asOf: string;
  today: string;
}

function reportsOf(tour: Tour, reports: ReportsToday | null): TourSummary["reports"] {
  if (!reports) {
    return null;
  }
  // Reports are Camptocamp outings, linked from the tour's Camptocamp page: its first source
  // while Camptocamp is the only one. A second source must look the Camptocamp link up here.
  const [camptocamp] = tour.sources;
  return {
    value: recentReports(reports.data, tour.id, reports.today),
    source: { name: REPORT_SOURCE.name, url: camptocamp.url },
    license: REPORT_SOURCE.license,
    asOf: reports.asOf,
    method: "stated",
  };
}

function summary(tour: Tour): Omit<TourSummary, "travel" | "weather" | "reports"> {
  const [primary] = tour.sources;
  const sourced = <T>(value: T, method: Sourced<T>["method"]): Sourced<T> => ({
    value,
    source: { name: TOUR_SOURCES[primary.source].name, url: primary.url },
    license: TOUR_SOURCES[primary.source].license,
    asOf: primary.fetchedAt,
    method,
  });
  const stated = (value: number | null) => (value === null ? null : sourced(value, "stated"));
  return {
    id: tour.id,
    activity: tour.activity,
    title: tour.title,
    url: primary.url,
    routeType: tour.routeType,
    grade:
      tour.grade &&
      sourced({ label: tour.grade.label, original: tour.grade.original, rank: tour.grade.rank }, "parsed"),
    ascentM: stated(tour.ascentM),
    descentM: stated(tour.descentM),
    highestPointM: stated(tour.highestPointM),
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
 * The tours of `tours` (one activity) matching `search`, one page of them. With `travel`,
 * each tour gets its travel that day, tours without a way there and back drop out, and
 * the travel limit applies. With `weather`, each tour gets its forecast and ratings for the
 * day, and the minimum weather and conditions apply; `snow` adds the snow measured near each
 * waypoint, which doesn't change a rating. `reports` adds each tour's recent reports, which
 * change neither a rating nor the order; with `withReports` only tours that have one are listed.
 */
export function filterTours(
  tours: readonly Tour[],
  search: TourSearch,
  travel: TravelDay | null,
  weather: WeatherDay | null,
  avalanche: AvalancheDay | null = null,
  snow: MeasuredSnow | null = null,
  reports: ReportsToday | null = null,
): TourResults {
  const ranks = new Set(search.grades.flatMap((grade) => grade.ranks));
  const types = new Set(search.routeTypes);
  const matching: TourSummary[] = [];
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
    if (search.withReports && recent !== null && recent.value.length === 0) {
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
      matching.push({ ...summary(tour), travel: null, weather: forecast, reports: recent });
      continue;
    }
    const day = tourTravel(tour, travel, ACTIVITY_PROFILES[tour.activity].travel);
    if (day === null || (search.travelHours !== null && day.minutes > search.travelHours * 60)) {
      continue;
    }
    matching.push({ ...summary(tour), travel: day, weather: forecast, reports: recent });
  }

  // Without travel times for the day, a list sorted by them is sorted by name.
  const sort = search.sort === "travel" && travel === null ? "name" : search.sort;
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
