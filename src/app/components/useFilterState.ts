import { useCallback, useEffect, useRef, useState } from "react";
import { CHECK_SOURCES, DATA_CHECKS, type DataCheck } from "@/lib/tours/data-check";
import type { TourSource } from "@/lib/tours/sources";
import { TOUR_KINDS, type TourKind } from "@/lib/tours/kind";
import { gradeGroups } from "@/lib/grades";
import {
  ACTIVITY_SLUG,
  ASCENT_BOUNDS,
  GRADE_SCALE,
  nextDay,
  parseTourSearch,
  ROUTE_TYPES,
  tourSearchQuery,
  TRAVEL_BOUNDS,
  UNKNOWN_GRADE,
  type MinRating,
  type TourSearch,
} from "@/lib/tour-search";
import { TOUR_ACTIVITIES, type RouteType, type TourActivity } from "@/lib/tours/tour";
import { useApplySearch } from "./SearchShell";
import { useRememberedFilters } from "./useRememberedFilters";

export type Span = { min: number; max: number };

export interface FilterState {
  date: string;
  /** The station travel starts from; null for the default. */
  from: string | null;
  activity: TourActivity;
  /** The labels chosen, with UNKNOWN_GRADE for tours without a grade. */
  grades: Record<TourActivity, string[]>;
  routeTypes: RouteType[];
  /** The travel slider; its top end means no limit. */
  travelHours: number;
  ascentM: Span;
  kinds: TourKind[];
  days: number[];
  withReports: boolean;
  checks: DataCheck[];
  sources: TourSource[];
  minWeather: MinRating;
  minConditions: MinRating;
}

export function fromSearch(search: TourSearch, tomorrow: string): FilterState {
  return {
    date: search.date ?? tomorrow,
    from: search.from,
    activity: search.activity,
    grades: Object.fromEntries(
      TOUR_ACTIVITIES.map((activity) => [
        activity,
        activity === search.activity
          ? [...search.grades.map((grade) => grade.label), ...(search.unknownGrade ? [UNKNOWN_GRADE] : [])]
          : [],
      ]),
    ) as Record<TourActivity, string[]>,
    routeTypes: search.routeTypes,
    travelHours: search.travelHours ?? TRAVEL_BOUNDS.max,
    ascentM: { min: search.ascentM.min ?? ASCENT_BOUNDS.min, max: search.ascentM.max ?? ASCENT_BOUNDS.max },
    kinds: search.kinds,
    days: search.days,
    withReports: search.withReports,
    checks: search.checks,
    sources: search.sources,
    minWeather: search.minWeather,
    minConditions: search.minConditions,
  };
}

/** What of the search isn't a filter: the table header sets the order, the switch above it the view. */
type Display = Pick<TourSearch, "sort" | "order" | "view">;

/** The search the filters ask for. */
function toSearch(state: FilterState, tomorrow: string, display: Display): TourSearch {
  const chosen = new Set(state.grades[state.activity]);
  return {
    date: state.date === tomorrow ? null : state.date,
    from: state.from,
    activity: state.activity,
    grades: gradeGroups(GRADE_SCALE[state.activity]).filter((group) => chosen.has(group.label)),
    unknownGrade: chosen.has(UNKNOWN_GRADE),
    routeTypes: ROUTE_TYPES.filter((type) => state.routeTypes.includes(type)),
    travelHours: state.travelHours < TRAVEL_BOUNDS.max ? state.travelHours : null,
    ascentM: {
      min: state.ascentM.min > ASCENT_BOUNDS.min ? state.ascentM.min : null,
      max: state.ascentM.max < ASCENT_BOUNDS.max ? state.ascentM.max : null,
    },
    kinds: TOUR_KINDS.filter((kind) => state.kinds.includes(kind)),
    days: [...state.days].sort((a, b) => a - b),
    withReports: state.withReports,
    checks: DATA_CHECKS.filter((check) => state.checks.includes(check)),
    sources: CHECK_SOURCES.filter((source) => state.sources.includes(source)),
    minWeather: state.minWeather,
    minConditions: state.minConditions,
    sort: display.sort,
    order: display.order,
    view: display.view,
    // A changed filter is a new search: nothing is chosen in it.
    tour: null,
    page: 1,
  };
}

type Slider = "travelHours" | "ascentM";

function parseQuery(query: string): TourSearch {
  const params = new URLSearchParams(query);
  return parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
}

/**
 * The filters' state, kept in step with the URL: a change updates the URL shortly after, and
 * back, forward and the remembered filters update the state. Each change is a step in the
 * browser's history, so Back undoes it; moving the same slider again changes its step.
 */
export function useFilterState(search: TourSearch, today: string) {
  const tomorrow = nextDay(today);
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search, tomorrow));
  /** The slider the last step came from, if it was one. */
  const slider = useRef<Slider | null>(null);
  const moved = useRef<Slider | null>(null);
  /** The query asked for, until its results are here. */
  const asked = useRef<string | null>(null);
  const display = { sort: search.sort, order: search.order, view: search.view };
  const target = tourSearchQuery(toSearch(state, tomorrow, display));
  // The URL's search as the filters would write it: a URL that only spells out defaults (tomorrow's
  // date, the longest travel time) or lists values in another order is no change, and stays as it is.
  // Rewriting it would render the table again and close the tour the user just opened.
  const asFilters = (other: TourSearch) => tourSearchQuery(toSearch(fromSearch(other, tomorrow), tomorrow, display));
  const current = asFilters(search);

  const applyChange = () => {
    // Nothing to do when its results are on the way: asked for already (remembered filters, the
    // form), or the URL is there first, as after Back. A step then would undo the going back.
    if (target === current || target === asked.current || target === asFilters(parseQuery(window.location.search))) {
      return;
    }
    asked.current = target;
    apply(target, { step: moved.current === null || moved.current !== slider.current });
    slider.current = moved.current;
  };
  const latest = useRef(applyChange);
  useEffect(() => {
    latest.current = applyChange;
  });

  // Apply a change once the user pauses (sliders change on every step).
  useEffect(() => {
    if (target === current) {
      asked.current = null;
      return undefined;
    }
    const timer = setTimeout(() => latest.current(), 300);
    return () => clearTimeout(timer);
  }, [target, current]);

  // Back and forward change the URL without this component: follow it.
  useEffect(() => {
    const follow = () => {
      asked.current = null;
      slider.current = null;
      setState(fromSearch(parseQuery(window.location.search), tomorrow));
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [tomorrow]);

  const restore = useCallback(
    (query: string) => {
      // Stored filters may hold parameters that no longer exist: keep what still parses.
      const restored = fromSearch(parseQuery(query), tomorrow);
      const parsed = parseQuery(query);
      const normalized = tourSearchQuery(toSearch(restored, tomorrow, parsed));
      setState(restored);
      asked.current = normalized;
      apply(normalized);
      return normalized;
    },
    [apply, tomorrow],
  );
  useRememberedFilters(target, restore);

  const update = (change: Partial<FilterState>) => {
    moved.current = null;
    setState((previous) => ({ ...previous, ...change }));
  };
  /** A slider's change: it comes in many small ones, which together are one step. */
  const slide = <Key extends Slider>(key: Key, value: FilterState[Key]) => {
    moved.current = key;
    setState((previous) => ({ ...previous, [key]: value }));
  };
  /** Clears every filter except the date, the station and the activity. */
  const reset = () =>
    update({
      ...fromSearch(parseTourSearch({ activity: ACTIVITY_SLUG[state.activity] }), tomorrow),
      date: state.date,
      from: state.from,
    });

  return { state, update, slide, reset, submit: applyChange };
}
