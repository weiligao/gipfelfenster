import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACTIVITY_SLUG,
  BARRIER_FREE_BOUNDS,
  CLIMB_BOUNDS,
  distanceBounds,
  MEASURED_ACTIVITIES,
  type MeasuredActivity,
  GRADED_ACTIVITIES,
  gradeBounds,
  hasDistance,
  hasGrades,
  hasSkiStyles,
  nextDay,
  parseTourQuery,
  parseTourSearch,
  searchText,
  tourSearchQuery,
  TRAVEL_BOUNDS,
  type GradedActivity,
  type MinRating,
  type Range,
  type RangeBounds,
  type TourSearch,
} from "@/lib/tour-search";
import { showsClosures } from "@/lib/activities";
import type { SkiStyle } from "@/lib/ski-styles";
import type { TourActivity } from "@/lib/tours/tour";
import { useApplySearch } from "./SearchShell";
import { useRememberedFilters } from "./useRememberedFilters";

export type Span = { min: number; max: number };

export interface FilterState {
  date: string;
  /** The station travel starts from; null for the default. */
  from: string | null;
  activity: TourActivity;
  /** The text search as typed. */
  text: string;
  /** The slider of each activity with grades, as places on its scale. */
  grades: Record<GradedActivity, Span>;
  /** The switch for barrier-free hikes, and the slider over their levels that it enables. */
  onlyBarrierFree: boolean;
  barrierFree: Span;
  /** The style of cross-country trails; null for any. */
  skiStyle: SkiStyle | null;
  /** The travel slider; its top end means no limit. */
  travelHours: number;
  ascentM: Span;
  descentM: Span;
  /** The slider of each activity with lengths, as their ranges differ. */
  distanceKm: Record<MeasuredActivity, Span>;
  withoutConnection: boolean;
  withReports: boolean;
  withClosed: boolean;
  minWeather: MinRating;
  minConditions: MinRating;
}

const OPEN: Range = { min: null, max: null };

/** A slider's handles for a range: an open side is at the track's end. */
const toSpan = ({ min, max }: Range, bounds: RangeBounds): Span => ({ min: min ?? bounds.min, max: max ?? bounds.max });

const toRange = ({ min, max }: Span, bounds: RangeBounds): Range => ({
  min: min > bounds.min ? min : null,
  max: max < bounds.max ? max : null,
});

export function fromSearch(search: TourSearch, tomorrow: string): FilterState {
  return {
    date: search.date ?? tomorrow,
    from: search.from,
    activity: search.activity,
    text: search.text,
    grades: Object.fromEntries(
      GRADED_ACTIVITIES.map((activity) => [
        activity,
        toSpan(activity === search.activity ? search.grade : OPEN, gradeBounds(activity)),
      ]),
    ) as Record<GradedActivity, Span>,
    onlyBarrierFree: search.barrierFree !== null,
    barrierFree: toSpan(search.barrierFree ?? OPEN, BARRIER_FREE_BOUNDS),
    skiStyle: search.skiStyle,
    travelHours: search.travelHours ?? TRAVEL_BOUNDS.max,
    ascentM: toSpan(search.ascentM, CLIMB_BOUNDS),
    descentM: toSpan(search.descentM, CLIMB_BOUNDS),
    distanceKm: Object.fromEntries(
      MEASURED_ACTIVITIES.map((activity) => [
        activity,
        toSpan(activity === search.activity ? search.distanceKm : OPEN, distanceBounds(activity)),
      ]),
    ) as Record<MeasuredActivity, Span>,
    withoutConnection: search.withoutConnection,
    withReports: search.withReports,
    withClosed: search.withClosed,
    minWeather: search.minWeather,
    minConditions: search.minConditions,
  };
}

/** What of the search isn't a filter: the table header sets the order, the switch above it the view. */
type Display = Pick<TourSearch, "sort" | "order" | "view">;

/** Whether only barrier-free trails are asked for: the switch applies to hikes. */
export const wantsBarrierFree = ({ activity, onlyBarrierFree }: FilterState) =>
  activity === "hiking" && onlyBarrierFree;

/** The style asked for: the choice applies to cross-country trails. */
export const wantedSkiStyle = ({ activity, skiStyle }: FilterState) => (hasSkiStyles(activity) ? skiStyle : null);

/** Whether closed tours are listed too: the switch applies only where closures are shown. */
export const includesClosed = ({ activity, withClosed }: FilterState) => withClosed && showsClosures(activity);

/** The search the filters ask for. */
function toSearch(state: FilterState, tomorrow: string, display: Display): TourSearch {
  return {
    date: state.date === tomorrow ? null : state.date,
    from: state.from,
    activity: state.activity,
    text: searchText(state.text),
    grade:
      hasGrades(state.activity) && !wantsBarrierFree(state)
        ? toRange(state.grades[state.activity], gradeBounds(state.activity))
        : OPEN,
    barrierFree: wantsBarrierFree(state) ? toRange(state.barrierFree, BARRIER_FREE_BOUNDS) : null,
    skiStyle: wantedSkiStyle(state),
    travelHours: state.travelHours < TRAVEL_BOUNDS.max ? state.travelHours : null,
    ascentM: toRange(state.ascentM, CLIMB_BOUNDS),
    descentM: toRange(state.descentM, CLIMB_BOUNDS),
    distanceKm: hasDistance(state.activity)
      ? toRange(state.distanceKm[state.activity], distanceBounds(state.activity))
      : OPEN,
    withoutConnection: state.withoutConnection,
    withReports: state.withReports,
    withClosed: includesClosed(state),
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

/** What changes in many small steps: the sliders and the text field. */
type Gradual = "travelHours" | "grades" | "barrierFree" | "ascentM" | "descentM" | "distanceKm" | "text";

/**
 * The filters' state, kept in step with the URL: a change updates the URL shortly after, and
 * back, forward and the remembered filters update the state. Each change is a step in the
 * browser's history, so Back undoes it; moving the same slider again, or typing on, changes its step.
 */
export function useFilterState(search: TourSearch, today: string) {
  const tomorrow = nextDay(today);
  const apply = useApplySearch();
  const [state, setState] = useState(() => fromSearch(search, tomorrow));
  /** The slider or text field the last step came from, if it was one. */
  const slider = useRef<Gradual | null>(null);
  const moved = useRef<Gradual | null>(null);
  /** The query asked for, until its results are here. */
  const asked = useRef<string | null>(null);
  const display = { sort: search.sort, order: search.order, view: search.view };
  const target = tourSearchQuery(toSearch(state, tomorrow, display));
  // The URL's search as the filters would write it: a URL that only spells out defaults (tomorrow's
  // date, the longest travel time) or lists values in another order is no change, and stays as it is.
  // Rewriting it would render the table again.
  const asFilters = (other: TourSearch) => tourSearchQuery(toSearch(fromSearch(other, tomorrow), tomorrow, display));
  const current = asFilters(search);

  const applyChange = () => {
    // Nothing to do when its results are on the way: asked for already (remembered filters, the
    // form), or the URL is there first, as after Back. A step then would undo the going back.
    if (
      target === current ||
      target === asked.current ||
      target === asFilters(parseTourQuery(window.location.search))
    ) {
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
      setState(fromSearch(parseTourQuery(window.location.search), tomorrow));
    };
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [tomorrow]);

  const restore = useCallback(
    (query: string) => {
      // Stored filters may hold parameters that no longer exist: keep what still parses.
      const restored = fromSearch(parseTourQuery(query), tomorrow);
      const parsed = parseTourQuery(query);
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
  /** A change of a slider or the text: it comes in many small ones, which together are one step. */
  const slide = <Key extends Gradual>(key: Key, value: FilterState[Key]) => {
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
