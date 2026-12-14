import type { TourActivity } from "./catalogue/camptocamp";
import { gradeGroups, type GradeGroup, type GradeScale } from "./grades";

/**
 * The tour search as the URL carries it, so a search can be bookmarked and shared and
 * nothing about the user is stored on the server. Values that don't parse are ignored,
 * as if the filter were not set.
 */
export interface TourSearch {
  /** The day, YYYY-MM-DD; null for tomorrow, the default (resolved with today's date). */
  date: string | null;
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
  /** Most hours in trains and buses, there and back; null for no limit. */
  travelHours: number | null;
  /** Earliest departure from home, minutes after midnight. */
  leaveFrom: number;
  /** Latest arrival home, minutes after midnight (past 24:00 is after midnight); null for the last connection. */
  homeBy: number | null;
  sort: TourSort;
  /** How many pages of PAGE_SIZE tours are shown, from the first ("Mehr anzeigen" adds one). */
  page: number;
}

export type TourSort = "travel" | "name";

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
/** Travel there and back; the top end means no limit. */
export const TRAVEL_BOUNDS: RangeBounds = { min: 1, max: 8, step: 0.5 };

const halfHours = (from: number, to: number) => Array.from({ length: (to - from) / 30 + 1 }, (_, i) => from + i * 30);
/** "Abfahrt ab": 04:00 to 12:00, the pipeline's window for the way there. */
export const LEAVE_CHOICES = halfHours(4 * 60, 12 * 60);
export const DEFAULT_LEAVE_FROM = 6 * 60;
/** "Zuhause bis": 12:00 to 01:00, the pipeline's window for the way home. */
export const HOME_CHOICES = halfHours(12 * 60, 25 * 60);
/** Without "Zuhause bis", the latest arrival the travel rows hold. */
export const LAST_HOME = 25 * 60;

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

/** "HH:MM" for minutes after midnight, past 24:00 as written ("25:00"). */
export function formatTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** One of `choices`, written "HH:MM"; null for anything else. */
function time(text: string, choices: readonly number[]): number | null {
  return choices.find((choice) => formatTime(choice) === text) ?? null;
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

/** The next Saturday and Sunday after `today`, in date order. */
export function nextWeekend(today: string): string[] {
  const week: string[] = [];
  for (let day = nextDay(today); week.length < 7; day = nextDay(day)) {
    week.push(day);
  }
  return week.filter((day) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()));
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

export function parseTourSearch(params: SearchParams): TourSearch {
  const activity = ACTIVITIES.find((candidate) => candidate === first(params, "activity")) ?? "skitouring";
  const chosen = new Set(all(params, GRADE_PARAM[activity]));
  const buffer = BUFFER_CHOICES.find((choice) => String(choice) === first(params, "buffer"));
  const page = Number(first(params, "page"));
  return {
    date: date(first(params, "date")),
    activity,
    grades: gradeGroups(GRADE_SCALE[activity]).filter((group) => chosen.has(group.label)),
    ascentM: range(params, RANGE_PARAMS.ascentM, ASCENT_BOUNDS),
    hours: range(params, RANGE_PARAMS.hours, HOURS_BOUNDS),
    bufferPercent: buffer ?? DEFAULT_BUFFER_PERCENT,
    hideUnknown: first(params, "unknown") === "hide",
    travelHours: upTo(first(params, "travelMax"), TRAVEL_BOUNDS),
    leaveFrom: time(first(params, "leave"), LEAVE_CHOICES) ?? DEFAULT_LEAVE_FROM,
    homeBy: time(first(params, "home"), HOME_CHOICES.slice(0, -1)),
    sort: first(params, "sort") === "name" ? "name" : "travel",
    page: Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** The query string for a search, e.g. for the "Mehr anzeigen" link. */
export function tourSearchQuery(search: TourSearch): string {
  const params = new URLSearchParams();
  if (search.date !== null) {
    params.set("date", search.date);
  }
  params.set("activity", search.activity);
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
  if (search.travelHours !== null) {
    params.set("travelMax", String(search.travelHours));
  }
  if (search.leaveFrom !== DEFAULT_LEAVE_FROM) {
    params.set("leave", formatTime(search.leaveFrom));
  }
  if (search.homeBy !== null) {
    params.set("home", formatTime(search.homeBy));
  }
  if (search.sort !== "travel") {
    params.set("sort", search.sort);
  }
  if (search.page > 1) {
    params.set("page", String(search.page));
  }
  return `?${params.toString()}`;
}
