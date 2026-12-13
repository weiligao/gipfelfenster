import type { TourActivity } from "./catalogue/camptocamp";
import { gradeGroups, type GradeGroup, type GradeScale } from "./grades";

/**
 * The tour search as the URL carries it, so a search can be bookmarked and shared and
 * nothing about the user is stored on the server. Values that don't parse are ignored,
 * as if the filter were not set.
 */
export interface TourSearch {
  activity: TourActivity;
  /** Main grades to show (any of them); empty for all. */
  grades: GradeGroup[];
  /** Ascent in metres; null ends are open. */
  ascentM: Range;
  /** Duration including the buffer, in hours; null ends are open. */
  hours: Range;
  /** Added to the calculated moving time for breaks and transitions. */
  bufferPercent: number;
  /** Hide tours where a value the search filters on is unknown. */
  hideUnknown: boolean;
  /** How many pages of PAGE_SIZE tours are shown, from the first ("Mehr anzeigen" adds one). */
  page: number;
}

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

export const HOURS_BOUNDS: RangeBounds = { min: 0, max: 12, step: 0.5 };
export const ASCENT_BOUNDS: RangeBounds = { min: 0, max: 2500, step: 100 };

/** The buffers the form offers, in percent. */
export const BUFFER_CHOICES = [0, 10, 20, 30, 40, 50] as const;
export const DEFAULT_BUFFER_PERCENT = 20;
/** Tours shown at first and added by each "Mehr anzeigen". */
export const PAGE_SIZE = 50;
/** At most 1'000 tours in one page: keeps a public request cheap. Beyond that, filter. */
export const MAX_PAGE = 20;

export const ACTIVITIES: readonly TourActivity[] = ["skitouring", "snowshoeing"];

export const GRADE_SCALE: Record<TourActivity, GradeScale> = {
  skitouring: "sac-ski",
  snowshoeing: "sac-snowshoe",
};

/**
 * One parameter per scale, repeated for each chosen grade (`skiGrade=WS&skiGrade=ZS`).
 * Without JavaScript the form holds the chips of both activities and CSS shows the
 * ones for the chosen activity.
 */
export const GRADE_PARAM: Record<TourActivity, string> = {
  skitouring: "skiGrade",
  snowshoeing: "snowshoeGrade",
};

export const RANGE_PARAMS = {
  hours: { min: "hoursMin", max: "hoursMax" },
  ascentM: { min: "ascentMin", max: "ascentMax" },
} as const;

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

function range(params: SearchParams, names: { min: string; max: string }, bounds: RangeBounds): Range {
  const min = inside(first(params, names.min), bounds);
  const max = inside(first(params, names.max), bounds);
  if (min !== null && max !== null && min > max) {
    return { min: max, max: min };
  }
  return { min, max };
}

export function parseTourSearch(params: SearchParams): TourSearch {
  const activity = ACTIVITIES.find((candidate) => candidate === first(params, "activity")) ?? "skitouring";
  const chosen = new Set(all(params, GRADE_PARAM[activity]));
  const buffer = BUFFER_CHOICES.find((choice) => String(choice) === first(params, "buffer"));
  const page = Number(first(params, "page"));
  return {
    activity,
    grades: gradeGroups(GRADE_SCALE[activity]).filter((group) => chosen.has(group.label)),
    ascentM: range(params, RANGE_PARAMS.ascentM, ASCENT_BOUNDS),
    hours: range(params, RANGE_PARAMS.hours, HOURS_BOUNDS),
    bufferPercent: buffer ?? DEFAULT_BUFFER_PERCENT,
    hideUnknown: first(params, "unknown") === "hide",
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** The query string for a search, e.g. for the "Mehr anzeigen" link. */
export function tourSearchQuery(search: TourSearch): string {
  const params = new URLSearchParams({ activity: search.activity });
  for (const grade of search.grades) {
    params.append(GRADE_PARAM[search.activity], grade.label);
  }
  for (const key of ["hours", "ascentM"] as const) {
    const { min, max } = search[key];
    if (min !== null) {
      params.set(RANGE_PARAMS[key].min, String(min));
    }
    if (max !== null) {
      params.set(RANGE_PARAMS[key].max, String(max));
    }
  }
  if (search.bufferPercent !== DEFAULT_BUFFER_PERCENT) {
    params.set("buffer", String(search.bufferPercent));
  }
  if (search.hideUnknown) {
    params.set("unknown", "hide");
  }
  if (search.page > 1) {
    params.set("page", String(search.page));
  }
  return `?${params.toString()}`;
}
