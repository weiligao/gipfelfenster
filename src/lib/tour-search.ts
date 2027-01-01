import { showsClosures } from "./activities";
import { TOUR_ACTIVITIES, type TourActivity } from "./tours/tour";
import { BARRIER_FREE_LEVELS, gradeGroups, type GradeGroup, type GradeScale } from "./grades";
import { SKI_STYLES, type SkiStyle } from "./ski-styles";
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
  /**
   * Only barrier-free hikes with one of these levels for wheelchairs, as places from 1 for the easiest; null for all
   * hikes. All of them are T1, so `grade` doesn't apply with it.
   */
  barrierFree: Range | null;
  /** Only cross-country trails groomed for this style; null for all, and for every other activity. */
  skiStyle: SkiStyle | null;
  /** Ascent in meters; null ends are open. A tour without one passes only when both are. */
  ascentM: Range;
  /** Descent in meters, like the ascent. */
  descentM: Range;
  /** Length in kilometers, like the ascent; only for activities with lengths (`hasDistance`). */
  distanceKm: Range;
  /** Also tours without a stop at their start and end or without a connection that day (off by default). */
  withoutConnection: boolean;
  /** Only tours with a report of the last days (off by default); applies once there are reports. */
  withReports: boolean;
  /** Also tours that a closure without a reported detour blocks that day (off by default); only where closures are shown. */
  withClosed: boolean;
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
  "name" | "grade" | "distance" | "ascent" | "descent" | "target" | "travel" | "weather" | "conditions";
export const SORTS: readonly TourSort[] = [
  "name",
  "grade",
  "distance",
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
  cross_country_skiing: "cross-country",
  hiking: "sac-hiking",
  via_ferrata: "via-ferrata",
  mountaineering: "sac-alpine",
  rock_climbing: "french-rock",
  ice_climbing: "wi-ice",
  cycling: "cycling",
  mountain_biking: "mtb-descent",
} as const satisfies Record<TourActivity, GradeScale | null>;

/** An activity whose tours have grades: only these can be filtered by them. */
export type GradedActivity = {
  [Activity in TourActivity]: (typeof GRADE_SCALE)[Activity] extends null ? never : Activity;
}[TourActivity];

export const hasGrades = (activity: TourActivity): activity is GradedActivity => GRADE_SCALE[activity] !== null;

export const GRADED_ACTIVITIES: readonly GradedActivity[] = ACTIVITIES.filter(hasGrades);

const upToKm = (max: number): RangeBounds => ({ min: 0, max, step: 1 });

/**
 * The slider over each activity's length in kilometers; null where no source states one: only the signposted routes' do.
 * At most 3 in 100 are longer than its end (1 January 2027: hikes up to 35 km, winter hikes 17, cross-country trails 46,
 * rides 77).
 */
const DISTANCE_BOUNDS = {
  skitouring: null,
  snowshoeing: upToKm(15),
  winter_hiking: upToKm(15),
  cross_country_skiing: upToKm(30),
  hiking: upToKm(30),
  via_ferrata: null,
  mountaineering: null,
  rock_climbing: null,
  ice_climbing: null,
  cycling: upToKm(70),
  mountain_biking: upToKm(70),
} satisfies Record<TourActivity, RangeBounds | null>;

/** An activity whose tours can have a length. */
export type MeasuredActivity = {
  [A in TourActivity]: (typeof DISTANCE_BOUNDS)[A] extends null ? never : A;
}[TourActivity];

export const hasDistance = (activity: TourActivity): activity is MeasuredActivity => DISTANCE_BOUNDS[activity] !== null;

export const MEASURED_ACTIVITIES: readonly MeasuredActivity[] = ACTIVITIES.filter(hasDistance);

export const distanceBounds = (activity: MeasuredActivity): RangeBounds => DISTANCE_BOUNDS[activity];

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
  cross_country_skiing: "cross-country-ski",
  hiking: "hike",
  via_ferrata: "via-ferrata-tour",
  mountaineering: "high-alpine-tour",
  rock_climbing: "climbing",
  ice_climbing: "ice-climbing",
  cycling: "cycling-tour",
  mountain_biking: "mountain-bike-tour",
};

/** The grade slider's ends: the places of an activity's main grades, from 1 for the easiest. */
export const gradeBounds = (activity: GradedActivity): RangeBounds => ({
  min: 1,
  max: gradesOf(activity).length,
  step: 1,
});

/** The slider over the levels of barrier-free trails, `BARRIER_FREE_LEVELS` from 1. */
export const BARRIER_FREE_BOUNDS: RangeBounds = { min: 1, max: BARRIER_FREE_LEVELS.length, step: 1 };
/** Says that only barrier-free hikes are listed; its slider has names of its own. */
export const BARRIER_FREE_PARAM = "barrier-free";
export const BARRIER_FREE_ONLY = "only";

/** The style of cross-country trails. */
export const SKI_STYLE_PARAM = "style";
/** Its value without a choice, which the form without JavaScript submits. */
export const ANY_SKI_STYLE = "any";

/** The only activity with the filter by style. */
export const hasSkiStyles = (activity: TourActivity): boolean => activity === "cross_country_skiing";

/** The text search's parameter. */
export const TEXT_PARAM = "q";

/** `no` on a link whose filters the browser isn't to remember (`useRememberedFilters`); the search itself ignores it. */
export const REMEMBER_PARAM = "remember";
/** Longer than any title someone would type. */
export const MAX_TEXT = 100;

export const RANGE_PARAMS = {
  grade: { min: "grade-min", max: "grade-max" },
  barrierFree: { min: "barrier-free-min", max: "barrier-free-max" },
  ascentM: { min: "ascent-min", max: "ascent-max" },
  descentM: { min: "descent-min", max: "descent-max" },
  distanceKm: { min: "distance-min", max: "distance-max" },
} as const;

/** The travel-time limit's parameter. */
export const TRAVEL_PARAM = "travel-max";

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
export function daysBetween(from: string, to: string): string[] {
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
  const text = (name: string) => ofActivity(params, name, GRADED_ACTIVITIES.indexOf(activity));
  return places(text(RANGE_PARAMS.grade.min), text(RANGE_PARAMS.grade.max), gradeBounds(activity));
}

/** Submitted like the grades, in the order of `MEASURED_ACTIVITIES`. */
function distanceRange(params: SearchParams, activity: MeasuredActivity): Range {
  const names = RANGE_PARAMS.distanceKm;
  const index = MEASURED_ACTIVITIES.indexOf(activity);
  return range(
    { [names.min]: ofActivity(params, names.min, index), [names.max]: ofActivity(params, names.max, index) },
    names,
    distanceBounds(activity),
  );
}

/** A parameter's value, or the one at the activity's place where the form submitted one per activity. */
function ofActivity(params: SearchParams, name: string, index: number): string {
  const values = all(params, name);
  return values[values.length > 1 ? index : 0] ?? "";
}

/** A range of places on a scale, ends included: one place alone can be chosen at either end. */
function places(minText: string, maxText: string, bounds: RangeBounds): Range {
  const place = (text: string): number | null => {
    const value = /^\d+$/.test(text) ? Number(text) : 0;
    return value >= bounds.min && value <= bounds.max ? value : null;
  };
  const [from, to] = [place(minText) ?? bounds.min, place(maxText) ?? bounds.max];
  const [min, max] = [Math.min(from, to), Math.max(from, to)];
  return { min: min > bounds.min ? min : null, max: max < bounds.max ? max : null };
}

function barrierFreeRange(params: SearchParams, activity: TourActivity): Range | null {
  if (activity !== "hiking" || first(params, BARRIER_FREE_PARAM) !== BARRIER_FREE_ONLY) {
    return null;
  }
  const names = RANGE_PARAMS.barrierFree;
  return places(first(params, names.min), first(params, names.max), BARRIER_FREE_BOUNDS);
}

function skiStyle(params: SearchParams, activity: TourActivity): SkiStyle | null {
  const value = first(params, SKI_STYLE_PARAM);
  return hasSkiStyles(activity) ? (SKI_STYLES.find((style) => style === value) ?? null) : null;
}

function minRating(value: string): MinRating {
  return MIN_RATINGS.find((candidate) => candidate === value) ?? "good";
}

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
  const barrierFree = barrierFreeRange(params, activity);
  return {
    date: day,
    from: stop(first(params, "from")),
    activity,
    text: searchText(first(params, TEXT_PARAM)),
    grade: barrierFree ? { min: null, max: null } : gradeRange(params, activity),
    barrierFree,
    skiStyle: skiStyle(params, activity),
    ascentM: range(params, RANGE_PARAMS.ascentM, CLIMB_BOUNDS),
    descentM: range(params, RANGE_PARAMS.descentM, CLIMB_BOUNDS),
    distanceKm: hasDistance(activity) ? distanceRange(params, activity) : { min: null, max: null },
    withoutConnection: first(params, "connection") === "any",
    withReports: first(params, "reports") === "recent",
    withClosed: showsClosures(activity) && first(params, "closed") === "any",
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
  if (search.barrierFree) {
    params.set(BARRIER_FREE_PARAM, BARRIER_FREE_ONLY);
  }
  if (search.skiStyle) {
    params.set(SKI_STYLE_PARAM, search.skiStyle);
  }
  for (const key of ["grade", "barrierFree", "ascentM", "descentM", "distanceKm"] as const) {
    const { min, max } = search[key] ?? { min: null, max: null };
    if (min !== null) {
      params.set(RANGE_PARAMS[key].min, String(min));
    }
    if (max !== null) {
      params.set(RANGE_PARAMS[key].max, String(max));
    }
  }
  if (search.withoutConnection) {
    params.set("connection", "any");
  }
  if (search.withReports) {
    params.set("reports", "recent");
  }
  if (search.withClosed) {
    params.set("closed", "any");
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
