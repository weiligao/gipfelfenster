import { useCallback, useEffect, useState } from "react";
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
  grades: Record<TourActivity, string[]>;
  routeTypes: RouteType[];
  /** The travel slider; its top end means no limit. */
  travelHours: number;
  ascentM: Span;
  hideUnknown: boolean;
  withReports: boolean;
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
        activity === search.activity ? search.grades.map((grade) => grade.label) : [],
      ]),
    ) as Record<TourActivity, string[]>,
    routeTypes: search.routeTypes,
    travelHours: search.travelHours ?? TRAVEL_BOUNDS.max,
    ascentM: { min: search.ascentM.min ?? ASCENT_BOUNDS.min, max: search.ascentM.max ?? ASCENT_BOUNDS.max },
    hideUnknown: search.hideUnknown,
    withReports: search.withReports,
    minWeather: search.minWeather,
    minConditions: search.minConditions,
  };
}

/** The search the filters ask for; the table header sets the order (`sort`). */
function toSearch(state: FilterState, tomorrow: string, sort: Pick<TourSearch, "sort" | "order">): TourSearch {
  const chosen = new Set(state.grades[state.activity]);
  return {
    date: state.date === tomorrow ? null : state.date,
    from: state.from,
    activity: state.activity,
    grades: gradeGroups(GRADE_SCALE[state.activity]).filter((group) => chosen.has(group.label)),
    routeTypes: ROUTE_TYPES.filter((type) => state.routeTypes.includes(type)),
    travelHours: state.travelHours < TRAVEL_BOUNDS.max ? state.travelHours : null,
    ascentM: {
      min: state.ascentM.min > ASCENT_BOUNDS.min ? state.ascentM.min : null,
      max: state.ascentM.max < ASCENT_BOUNDS.max ? state.ascentM.max : null,
    },
    hideUnknown: state.hideUnknown,
    withReports: state.withReports,
    minWeather: state.minWeather,
    minConditions: state.minConditions,
    sort: sort.sort,
    order: sort.order,
    page: 1,
  };
}

function parseQuery(query: string): TourSearch {
  const params = new URLSearchParams(query);
  return parseTourSearch(Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)])));
}

/**
 * The filters' state, kept in step with the URL: a change updates the URL shortly after, and
 * back, forward and the remembered filters update the state.
 */
export function useFilterState(search: TourSearch, today: string) {
  const tomorrow = nextDay(today);
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search, tomorrow));
  const order = { sort: search.sort, order: search.order };
  const target = tourSearchQuery(toSearch(state, tomorrow, order));
  // The URL's search as the filters would write it: a URL that only spells out defaults (tomorrow's
  // date, the longest travel time) or lists values in another order is no change, and stays as it is.
  // Rewriting it would render the table again and close the tour the user just opened.
  const current = tourSearchQuery(toSearch(fromSearch(search, tomorrow), tomorrow, order));

  // Apply a change once the user pauses (sliders change on every step).
  useEffect(() => {
    if (target === current) {
      return undefined;
    }
    const timer = setTimeout(() => apply(target), 300);
    return () => clearTimeout(timer);
  }, [target, current, apply]);

  // Back and forward change the URL without this component: follow it.
  useEffect(() => {
    const follow = () => setState(fromSearch(parseQuery(window.location.search), tomorrow));
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [tomorrow]);

  const restore = useCallback(
    (query: string) => {
      // Stored filters may hold parameters that no longer exist: keep what still parses.
      const restored = fromSearch(parseQuery(query), tomorrow);
      const parsed = parseQuery(query);
      const normalized = tourSearchQuery(toSearch(restored, tomorrow, { sort: parsed.sort, order: parsed.order }));
      setState(restored);
      apply(normalized);
      return normalized;
    },
    [apply, tomorrow],
  );
  useRememberedFilters(target, restore);

  const update = (change: Partial<FilterState>) => setState((previous) => ({ ...previous, ...change }));
  /** Clears every filter except the date, the station and the activity. */
  const reset = () =>
    setState({
      ...fromSearch(parseTourSearch({ activity: ACTIVITY_SLUG[state.activity] }), tomorrow),
      date: state.date,
      from: state.from,
    });

  return { state, update, reset, submit: () => apply(target) };
}
