import { TOUR_ACTIVITIES, type RouteType, type TourActivity } from "./tours/tour";
import { gradeGroups, type GradeGroup, type GradeScale } from "./grades";
import { CHECK_SOURCES, DATA_CHECKS, type DataCheck } from "./tours/data-check";
import { stagesParam, type StageRef } from "./tours/combined";
import { STOP_ENDS, type StopEnds } from "./tours/ends";
import type { TourSource } from "./tours/sources";
import { ORIGINS } from "./travel/origins";

/**
 * The tour search as the URL carries it, so a search can be bookmarked and shared and
 * nothing about the user is stored on the server. Values that don't parse are ignored,
 * as if the filter were not set.
 */
export interface TourSearch {
  /** The day, YYYY-MM-DD; null for tomorrow, the default (resolved with today's date). */
  date: string | null;
  /** Swiss stop number of the station travel starts from; null for the default, `ORIGINS[0]`. */
  from: string | null;
  activity: TourActivity;
  /** Main grades to show (any of them); empty for all. */
  grades: GradeGroup[];
  /** Show tours without a grade: with `grades` set too, or alone. */
  unknownGrade: boolean;
  /** Round trip, traverse or both (empty: all). */
  routeTypes: RouteType[];
  /** Ascent in meters; null ends are open. A tour without one passes only when both are. */
  ascentM: Range;
  /** Where a tour has a stop (any of them); empty for all. By default at its start and its end. */
  stops: StopEnds[];
  /** Also tours whose stops have no connection that day (off by default); applies on days with travel times. */
  withoutConnection: boolean;
  /** In how many days (any of them), with UNKNOWN_DAYS; empty for all. By default one, or not stated. */
  days: number[];
  /** Only tours with a report of the last days (off by default); applies once there are reports. */
  withReports: boolean;
  /** Temporary, for checking the imports (`data-check.ts`): any of these; empty for all. */
  checks: DataCheck[];
  sources: TourSource[];
  /** Most hours in trains and buses, there and back; null for no limit. */
  travelHours: number | null;
  /** The weather and the conditions at least this good (default "good"); apply on days with a forecast. */
  minWeather: MinRating;
  minConditions: MinRating;
  /** The column the list is sorted by, and which way; unknown values always come last. */
  sort: TourSort;
  order: SortOrder;
  /** The matching tours as a list (the default) or on the map. */
  view: ResultView;
  /** The tour chosen on the map, by ID: shown even when the filters leave it out. Null for none. */
  tour: number | null;
  /** The page of PAGE_SIZE tours, from 1. "Mehr anzeigen" adds the next one below. */
  page: number;
}

export type TourSort =
  "type" | "name" | "grade" | "ascent" | "descent" | "highest" | "travel" | "weather" | "conditions";
export const SORTS: readonly TourSort[] = [
  "type",
  "name",
  "grade",
  "ascent",
  "descent",
  "highest",
  "travel",
  "weather",
  "conditions",
];
export type SortOrder = "asc" | "desc";
export type ResultView = "list" | "map";
export type MinRating = "any" | "fair" | "good";
export const MIN_RATINGS: readonly MinRating[] = ["any", "fair", "good"];
export const ROUTE_TYPES: readonly RouteType[] = ["round-trip", "traverse"];

export interface Range {
  min: number | null;
  max: number | null;
}

/** A slider's ends and step. A value at an end leaves that side open (e.g. "12+ h"). */
export interface RangeBounds {
  min: number;
  max: number;
  step: number;
}

export const ASCENT_BOUNDS: RangeBounds = { min: 0, max: 2500, step: 100 };
/** Travel there and back; the top end means no limit. */
export const TRAVEL_BOUNDS: RangeBounds = { min: 1, max: 8, step: 0.5 };

/** Tours shown at first and added by each "Mehr anzeigen". */
export const PAGE_SIZE = 20;

/** The activities the search offers: every imported one. */
export const ACTIVITIES: readonly TourActivity[] = TOUR_ACTIVITIES;

export const GRADE_SCALE: Record<TourActivity, GradeScale> = {
  skitouring: "sac-ski",
  snowshoeing: "sac-snowshoe",
  hiking: "sac-hiking",
  via_ferrata: "via-ferrata",
  mountaineering: "sac-alpine",
  rock_climbing: "french-rock",
  ice_climbing: "wi-ice",
  mountain_biking: "mtb-descent",
};

/**
 * Each activity's name in the URL (`activity=ski-tour`). The URL is kebab case: parameter
 * names and values alike. The code and the database keep the activity keys, which come from
 * Camptocamp's own names.
 */
export const ACTIVITY_SLUG: Record<TourActivity, string> = {
  skitouring: "ski-tour",
  snowshoeing: "snowshoe-tour",
  hiking: "hike",
  via_ferrata: "via-ferrata-tour",
  mountaineering: "high-alpine-tour",
  rock_climbing: "climbing",
  ice_climbing: "ice-climbing",
  mountain_biking: "mountain-bike-tour",
};

/**
 * One parameter for every activity, repeated for each chosen grade (`grade=WS&grade=ZS`), read
 * on the chosen activity's scale. Without JavaScript the form holds the chips of every activity
 * (CSS shows the chosen one's) and submits checked chips of hidden rows too: values of other
 * scales are ignored, but L … EX carries over between ski and high alpine tours.
 */
export const GRADE_PARAM = "grade";

export const RANGE_PARAMS = {
  ascentM: { min: "ascent-min", max: "ascent-max" },
} as const;

/** The travel-time limit's parameter. */
export const TRAVEL_PARAM = "travel-max";

/** The chip and URL value for tours without a grade or a number of days; no scale has such a grade. */
export const UNKNOWN = "unknown";

export const DEFAULT_STOPS: readonly StopEnds[] = ["both"];
/** Chosen among the numbers of days: tours whose source doesn't state any. */
export const UNKNOWN_DAYS = 0;
export const DEFAULT_DAYS: readonly number[] = [1, UNKNOWN_DAYS];
/** `stops` and `days` for all, since leaving them out means the default. */
const ALL = "all";

type SearchParams = Record<string, string | string[] | undefined>;

function all(params: SearchParams, key: string): string[] {
  const value = params[key] ?? [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim());
}

function first(params: SearchParams, key: string): string {
  return all(params, key)[0] ?? "";
}

/** A value strictly inside the bounds, on a step; null for an open end or anything else. */
function inside(text: string, bounds: RangeBounds): number | null {
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return null;
  }
  const value = Number(text);
  const onStep = Number.isInteger((value - bounds.min) / bounds.step);
  return onStep && value > bounds.min && value < bounds.max ? value : null;
}

/** A Swiss stop number other than the default origin's. */
function stop(text: string): string | null {
  return /^85\d{5}$/.test(text) && text !== ORIGINS[0].id ? text : null;
}

/** A real calendar date, YYYY-MM-DD. */
function date(text: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text) ? text : null;
}

/** The date in Switzerland at `now`, YYYY-MM-DD: the dates the timetable uses. */
export function swissDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(now);
}

/** The day after `today` (YYYY-MM-DD). */
export function nextDay(today: string): string {
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** The days after `from` up to `to` (both YYYY-MM-DD), `from` included. */
function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = nextDay(day)) {
    days.push(day);
  }
  return days;
}

/**
 * The dates the day filter offers: today up to the last date with travel times (at least
 * tomorrow), plus the chosen date if a link asks for another one.
 */
export function dateChoices(today: string, lastTravelDate: string | null, chosen: string): string[] {
  const tomorrow = nextDay(today);
  const days = daysBetween(today, lastTravelDate !== null && lastTravelDate > tomorrow ? lastTravelDate : tomorrow);
  return days.includes(chosen) ? days : [...days, chosen].sort();
}

/** A slider's upper limit: from its low end, on a step, below its top end (no limit). */
function upTo(text: string, bounds: RangeBounds): number | null {
  const value = inside(text, { ...bounds, min: bounds.min - bounds.step });
  return value !== null && value >= bounds.min ? value : null;
}

function range(params: SearchParams, names: { min: string; max: string }, bounds: RangeBounds): Range {
  const min = inside(first(params, names.min), bounds);
  const max = inside(first(params, names.max), bounds);
  if (min !== null && max !== null && min > max) {
    return { min: max, max: min };
  }
  return { min, max };
}

function minRating(value: string): MinRating {
  return MIN_RATINGS.find((candidate) => candidate === value) ?? "good";
}

function stopChoice(params: SearchParams): StopEnds[] {
  const values = all(params, "stops");
  const chosen = STOP_ENDS.filter((ends) => values.includes(ends));
  return chosen.length > 0 || values.includes(ALL) ? chosen : [...DEFAULT_STOPS];
}

/** Each once, in ascending order, "not stated" last. */
export function sortedDays(days: readonly number[]): number[] {
  return [...new Set(days)].sort((a, b) => Number(a === UNKNOWN_DAYS) - Number(b === UNKNOWN_DAYS) || a - b);
}

function dayCounts(params: SearchParams): number[] {
  const values = all(params, "days");
  const chosen = sortedDays([
    ...values.filter((value) => /^[1-9]\d?$/.test(value)).map(Number),
    ...(values.includes(UNKNOWN) ? [UNKNOWN_DAYS] : []),
  ]);
  return chosen.length > 0 || values.includes(ALL) ? chosen : [...DEFAULT_DAYS];
}

/** Whether `chosen` is the default choice; both are in the order the URL lists them. */
export const isDefault = <T>(chosen: readonly T[], preset: readonly T[]) =>
  chosen.length === preset.length && chosen.every((value, i) => value === preset[i]);

export function parseTourSearch(params: SearchParams): TourSearch {
  const slug = first(params, "activity");
  const activity = ACTIVITIES.find((candidate) => ACTIVITY_SLUG[candidate] === slug) ?? "skitouring";
  const chosen = new Set(all(params, GRADE_PARAM));
  const types = new Set(all(params, "type"));
  const sort = SORTS.find((candidate) => candidate === first(params, "sort"));
  const page = Number(first(params, "page"));
  const view = first(params, "view") === "map" ? "map" : "list";
  const tour = Number(first(params, "tour"));
  return {
    date: date(first(params, "date")),
    from: stop(first(params, "from")),
    activity,
    grades: gradeGroups(GRADE_SCALE[activity]).filter((group) => chosen.has(group.label)),
    unknownGrade: chosen.has(UNKNOWN),
    routeTypes: ROUTE_TYPES.filter((type) => types.has(type)),
    ascentM: range(params, RANGE_PARAMS.ascentM, ASCENT_BOUNDS),
    stops: stopChoice(params),
    withoutConnection: first(params, "connection") === "any",
    days: dayCounts(params),
    withReports: first(params, "reports") === "recent",
    checks: DATA_CHECKS.filter((check) => all(params, "check").includes(check)),
    sources: CHECK_SOURCES.filter((source) => all(params, "source").includes(source)),
    travelHours: upTo(first(params, TRAVEL_PARAM), TRAVEL_BOUNDS),
    minWeather: minRating(first(params, "weather")),
    minConditions: minRating(first(params, "conditions")),
    sort: sort ?? "travel",
    order: first(params, "order") === "desc" ? "desc" : "asc",
    view,
    tour: view === "map" && Number.isSafeInteger(tour) && tour >= 1 ? tour : null,
    // Past the last page, the results show the last one (filterTours).
    page: Number.isSafeInteger(page) && page >= 1 ? page : 1,
  };
}

/**
 * A tour's own page. Its URL has the day and the station travel starts from, but not the filters: they say which tours
 * to list, and the page shows one.
 */
export function tourPagePath(id: number, { date, from }: Pick<TourSearch, "date" | "from">): string {
  const params = new URLSearchParams();
  if (date !== null) {
    params.set("date", date);
  }
  if (from !== null) {
    params.set("from", from);
  }
  const query = params.toString();
  return `/tour/${id}${query ? `?${query}` : ""}`;
}

/** The page of a tour put together from stages. */
export function combinedTourPath(
  stages: readonly StageRef[],
  { date, from }: Pick<TourSearch, "date" | "from">,
): string {
  const params = new URLSearchParams({ stages: stagesParam(stages) });
  if (date !== null) {
    params.set("date", date);
  }
  if (from !== null) {
    params.set("from", from);
  }
  return `/tour/combined?${params.toString()}`;
}

/** The search of a query string. */
export function parseTourQuery(query: string): TourSearch {
  const params = new URLSearchParams(query);
  return parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
}

/** The query string for a search, without the page unless `page` is given. */
export function tourSearchQuery(search: TourSearch, page = 1): string {
  const params = new URLSearchParams();
  if (search.date !== null) {
    params.set("date", search.date);
  }
  if (search.from !== null) {
    params.set("from", search.from);
  }
  params.set("activity", ACTIVITY_SLUG[search.activity]);
  for (const grade of search.grades) {
    params.append(GRADE_PARAM, grade.label);
  }
  if (search.unknownGrade) {
    params.append(GRADE_PARAM, UNKNOWN);
  }
  for (const type of search.routeTypes) {
    params.append("type", type);
  }
  const { min, max } = search.ascentM;
  if (min !== null) {
    params.set(RANGE_PARAMS.ascentM.min, String(min));
  }
  if (max !== null) {
    params.set(RANGE_PARAMS.ascentM.max, String(max));
  }
  if (!isDefault(search.stops, DEFAULT_STOPS)) {
    for (const ends of search.stops.length > 0 ? search.stops : [ALL]) {
      params.append("stops", ends);
    }
  }
  if (search.withoutConnection) {
    params.set("connection", "any");
  }
  if (!isDefault(search.days, DEFAULT_DAYS)) {
    for (const count of search.days.length > 0 ? search.days : [ALL]) {
      params.append("days", count === UNKNOWN_DAYS ? UNKNOWN : String(count));
    }
  }
  if (search.withReports) {
    params.set("reports", "recent");
  }
  for (const check of search.checks) {
    params.append("check", check);
  }
  for (const source of search.sources) {
    params.append("source", source);
  }
  if (search.travelHours !== null) {
    params.set(TRAVEL_PARAM, String(search.travelHours));
  }
  if (search.minWeather !== "good") {
    params.set("weather", search.minWeather);
  }
  if (search.minConditions !== "good") {
    params.set("conditions", search.minConditions);
  }
  if (search.sort !== "travel") {
    params.set("sort", search.sort);
  }
  if (search.order === "desc") {
    params.set("order", "desc");
  }
  if (search.view === "map") {
    params.set("view", "map");
    if (search.tour !== null) {
      params.set("tour", String(search.tour));
    }
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  return `?${params.toString()}`;
}
