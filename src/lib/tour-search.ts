import { TOUR_ACTIVITIES, type TourActivity } from "./tours/tour";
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
  /** Words to find in the title or the target of the tours the filters leave; empty for all. */
  text: string;
  /** The easiest and the hardest main grade, as places on the activity's scale from 1 (`gradeBounds`); null ends are open. */
  grade: Range;
  /** Ascent in meters; null ends are open. A tour without one passes only when both are. */
  ascentM: Range;
  /** Descent in meters, like the ascent. */
  descentM: Range;
  /** Where a tour has a stop (any of them); empty for all. By default at its start and its end. */
  stops: StopEnds[];
  /** Also tours whose stops have no connection that day (off by default); applies on days with travel times. */
  withoutConnection: boolean;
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

export type TourSort = "name" | "grade" | "ascent" | "descent" | "target" | "travel" | "weather" | "conditions";
export const SORTS: readonly TourSort[] = [
  "name",
  "grade",
  "ascent",
  "descent",
  "target",
  "travel",
  "weather",
  "conditions",
];
export type SortOrder = "asc" | "desc";
export type ResultView = "list" | "map";
export type MinRating = "any" | "fair" | "good";
export const MIN_RATINGS: readonly MinRating[] = ["any", "fair", "good"];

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

/** Ascent and descent. */
export const CLIMB_BOUNDS: RangeBounds = { min: 0, max: 2500, step: 100 };
/** Travel there and back; the top end means no limit. */
export const TRAVEL_BOUNDS: RangeBounds = { min: 1, max: 8, step: 0.5 };

/** Tours shown at first and added by each "Mehr anzeigen". */
export const PAGE_SIZE = 20;

/** The activities the search offers: every imported one. */
export const ACTIVITIES: readonly TourActivity[] = TOUR_ACTIVITIES;

/** The scale of each activity's grades; null where the tours have none. */
export const GRADE_SCALE = {
  skitouring: "sac-ski",
  snowshoeing: "sac-snowshoe",
  winter_hiking: null,
  hiking: "sac-hiking",
  via_ferrata: "via-ferrata",
  mountaineering: "sac-alpine",
  rock_climbing: "french-rock",
  ice_climbing: "wi-ice",
  mountain_biking: "mtb-descent",
} as const satisfies Record<TourActivity, GradeScale | null>;

/** An activity whose tours have grades: only these can be filtered by them. */
export type GradedActivity = {
  [Activity in TourActivity]: (typeof GRADE_SCALE)[Activity] extends null ? never : Activity;
}[TourActivity];

export const hasGrades = (activity: TourActivity): activity is GradedActivity => GRADE_SCALE[activity] !== null;

export const GRADED_ACTIVITIES: readonly GradedActivity[] = ACTIVITIES.filter(hasGrades);

/** An activity's main grades, easiest first; none where its tours have no grade. */
export function gradesOf(activity: TourActivity): GradeGroup[] {
  const scale = GRADE_SCALE[activity];
  return scale === null ? [] : gradeGroups(scale);
}

/**
 * Each activity's name in the URL (`activity=ski-tour`). The URL is kebab case: parameter
 * names and values alike. The code and the database keep the activity keys, which come from
 * Camptocamp's own names.
 */
export const ACTIVITY_SLUG: Record<TourActivity, string> = {
  skitouring: "ski-tour",
  snowshoeing: "snowshoe-tour",
  winter_hiking: "winter-hike",
  hiking: "hike",
  via_ferrata: "via-ferrata-tour",
  mountaineering: "high-alpine-tour",
  rock_climbing: "climbing",
  ice_climbing: "ice-climbing",
  mountain_biking: "mountain-bike-tour",
};

/** The grade slider's ends: the places of an activity's main grades, from 1 for the easiest. */
export const gradeBounds = (activity: GradedActivity): RangeBounds => ({
  min: 1,
  max: gradesOf(activity).length,
  step: 1,
});

/** The text search's parameter. */
export const TEXT_PARAM = "q";
/** Longer than any title someone would type. */
export const MAX_TEXT = 100;

export const RANGE_PARAMS = {
  grade: { min: "grade-min", max: "grade-max" },
  ascentM: { min: "ascent-min", max: "ascent-max" },
  descentM: { min: "descent-min", max: "descent-max" },
} as const;

/** The travel-time limit's parameter. */
export const TRAVEL_PARAM = "travel-max";

export const DEFAULT_STOPS: readonly StopEnds[] = ["both"];
/** `stops` for all, since leaving it out means the default. */
const ALL = "all";

type SearchParams = Record<string, string | string[] | undefined>;

function all(params: SearchParams, key: string): string[] {
  const value = params[key] ?? [];
  return (Array.isArray(value) ? value : [value]).map((item) => item.trim());
}

function first(params: SearchParams, key: string): string {
  return all(params, key)[0] ?? "";
}

/** What was typed, as the URL has it: single spaces, none around. */
export const searchText = (typed: string) => typed.slice(0, MAX_TEXT).trim().replace(/\s+/g, " ");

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

/**
 * Without JavaScript the form holds the grade slider of every activity that has one (CSS shows the chosen one's) and
 * submits them all, in the order of `GRADED_ACTIVITIES`. Unlike the other sliders, one grade alone can be chosen at either end.
 */
function gradeRange(params: SearchParams, activity: TourActivity): Range {
  if (!hasGrades(activity)) {
    return { min: null, max: null };
  }
  const bounds = gradeBounds(activity);
  const place = (name: string): number | null => {
    const values = all(params, name);
    const text = values[values.length > 1 ? GRADED_ACTIVITIES.indexOf(activity) : 0] ?? "";
    const value = /^\d+$/.test(text) ? Number(text) : 0;
    return value >= bounds.min && value <= bounds.max ? value : null;
  };
  const [from, to] = [place(RANGE_PARAMS.grade.min) ?? bounds.min, place(RANGE_PARAMS.grade.max) ?? bounds.max];
  const [min, max] = [Math.min(from, to), Math.max(from, to)];
  return { min: min > bounds.min ? min : null, max: max < bounds.max ? max : null };
}

function minRating(value: string): MinRating {
  return MIN_RATINGS.find((candidate) => candidate === value) ?? "good";
}

function stopChoice(params: SearchParams): StopEnds[] {
  const values = all(params, "stops");
  const chosen = STOP_ENDS.filter((ends) => values.includes(ends));
  return chosen.length > 0 || values.includes(ALL) ? chosen : [...DEFAULT_STOPS];
}

/** Whether `chosen` is the default choice; both are in the order the URL lists them. */
export const isDefault = <T>(chosen: readonly T[], preset: readonly T[]) =>
  chosen.length === preset.length && chosen.every((value, i) => value === preset[i]);

/** The activity shown when none is chosen: ski tours from December to April, else hikes. */
function seasonActivity(day: string): TourActivity {
  const month = Number(day.slice(5, 7));
  return month === 12 || month <= 4 ? "skitouring" : "hiking";
}

/** `today` (Swiss time) decides the default activity when no date is chosen: tomorrow, the default date, counts. */
export function parseTourSearch(params: SearchParams, today = swissDate(new Date())): TourSearch {
  const slug = first(params, "activity");
  const day = date(first(params, "date"));
  const activity =
    ACTIVITIES.find((candidate) => ACTIVITY_SLUG[candidate] === slug) ?? seasonActivity(day ?? nextDay(today));
  const sort = SORTS.find((candidate) => candidate === first(params, "sort"));
  const page = Number(first(params, "page"));
  const view = first(params, "view") === "map" ? "map" : "list";
  const tour = Number(first(params, "tour"));
  return {
    date: day,
    from: stop(first(params, "from")),
    activity,
    text: searchText(first(params, TEXT_PARAM)),
    grade: gradeRange(params, activity),
    ascentM: range(params, RANGE_PARAMS.ascentM, CLIMB_BOUNDS),
    descentM: range(params, RANGE_PARAMS.descentM, CLIMB_BOUNDS),
    stops: stopChoice(params),
    withoutConnection: first(params, "connection") === "any",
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
  if (search.text !== "") {
    params.set(TEXT_PARAM, search.text);
  }
  for (const key of ["grade", "ascentM", "descentM"] as const) {
    const { min, max } = search[key];
    if (min !== null) {
      params.set(RANGE_PARAMS[key].min, String(min));
    }
    if (max !== null) {
      params.set(RANGE_PARAMS[key].max, String(max));
    }
  }
  if (!isDefault(search.stops, DEFAULT_STOPS)) {
    for (const ends of search.stops.length > 0 ? search.stops : [ALL]) {
      params.append("stops", ends);
    }
  }
  if (search.withoutConnection) {
    params.set("connection", "any");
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
