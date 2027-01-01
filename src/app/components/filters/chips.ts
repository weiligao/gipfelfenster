import { BARRIER_FREE_LEVELS, gradeIn } from "@/lib/grades";
import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import {
  BARRIER_FREE_BOUNDS,
  CLIMB_BOUNDS,
  distanceBounds,
  gradeBounds,
  gradesOf,
  hasDistance,
  hasGrades,
  TRAVEL_BOUNDS,
  type GradedActivity,
  type RangeBounds,
} from "@/lib/tour-search";
import { includesClosed, wantedSkiStyle, wantsBarrierFree, type FilterState, type Span } from "../useFilterState";

/** Whether a slider has a handle away from the track's ends. */
const isLimited = (value: Span, bounds: RangeBounds) => value.min > bounds.min || value.max < bounds.max;

export function rangeSummary(
  value: Span,
  bounds: RangeBounds,
  format: (n: number) => string,
  text: Messages["filters"],
) {
  const low = value.min > bounds.min;
  const high = value.max < bounds.max;
  if (low && high) {
    if (value.min === value.max) {
      return format(value.min);
    }
    return fill(text.between, { min: format(value.min), max: format(value.max) });
  }
  if (low) {
    return fill(text.atLeast, { value: format(value.min) });
  }
  if (high) {
    return fill(text.atMost, { value: format(value.max) });
  }
  return text.any;
}

/** The labels of an activity's main grades, by their place on the slider (from 1). */
export function gradeLabels(activity: GradedActivity, messages: Messages) {
  const grades = gradesOf(activity).map(({ label }) => gradeIn(messages, label));
  return { grades, format: (place: number) => grades[place - 1] ?? "" };
}

/** The levels of barrier-free trails, by their place on the slider (from 1). */
export function barrierFreeLabels(messages: Messages) {
  const levels = BARRIER_FREE_LEVELS.map((level) => messages.filters.barrierFreeLevels[level]);
  return { levels, format: (place: number) => levels[place - 1] ?? "" };
}

interface Chip {
  label: string;
  clear: Partial<FilterState>;
}

/** What is limited with the sliders always in the panel, each with the change that clears it. The others there always have a value. */
export function mainChips(state: FilterState, messages: Messages): Chip[] {
  const text = messages.filters;
  const chips: Chip[] = [];
  if (state.travelHours < TRAVEL_BOUNDS.max) {
    const hours = fill(text.hoursUnit, { value: formatNumber(state.travelHours, messages.intlLocale) });
    chips.push({
      label: fill(text.chip, { label: text.travel, value: fill(text.atMost, { value: hours }) }),
      clear: { travelHours: TRAVEL_BOUNDS.max },
    });
  }
  const { activity } = state;
  // Barrier-free trails are all T1: with their filter the grades don't apply.
  if (!hasGrades(activity) || wantsBarrierFree(state)) {
    return chips;
  }
  const grade = state.grades[activity];
  const bounds = gradeBounds(activity);
  if (isLimited(grade, bounds)) {
    chips.push({
      label: fill(text.chip, {
        label: text.grade,
        value: rangeSummary(grade, bounds, gradeLabels(activity, messages).format, text),
      }),
      clear: { grades: { ...state.grades, [activity]: { min: bounds.min, max: bounds.max } } },
    });
  }
  return chips;
}

/** What is set behind "Erweiterte Filter", each with the change that clears it. */
export function advancedChips(state: FilterState, messages: Messages): Chip[] {
  const text = messages.filters;
  const meters = (value: number) => fill(text.metersUnit, { value: formatNumber(value, messages.intlLocale) });
  const advanced: Chip[] = [];
  if (state.withoutConnection) {
    advanced.push({ label: text.withoutConnection, clear: { withoutConnection: false } });
  }
  for (const [key, label] of [
    ["ascentM", text.ascent],
    ["descentM", text.descent],
  ] as const) {
    if (isLimited(state[key], CLIMB_BOUNDS)) {
      advanced.push({
        label: fill(text.chip, { label, value: rangeSummary(state[key], CLIMB_BOUNDS, meters, text) }),
        clear: { [key]: { min: CLIMB_BOUNDS.min, max: CLIMB_BOUNDS.max } },
      });
    }
  }
  const { activity } = state;
  if (hasDistance(activity) && isLimited(state.distanceKm[activity], distanceBounds(activity))) {
    const bounds = distanceBounds(activity);
    const kilometers = (value: number) =>
      fill(text.kilometersUnit, { value: formatNumber(value, messages.intlLocale) });
    advanced.push({
      label: fill(text.chip, {
        label: text.distance,
        value: rangeSummary(state.distanceKm[activity], bounds, kilometers, text),
      }),
      clear: { distanceKm: { ...state.distanceKm, [activity]: { min: bounds.min, max: bounds.max } } },
    });
  }
  if (wantsBarrierFree(state)) {
    advanced.push({
      label: fill(text.chip, {
        label: text.barrierFree,
        value: rangeSummary(state.barrierFree, BARRIER_FREE_BOUNDS, barrierFreeLabels(messages).format, text),
      }),
      clear: {
        onlyBarrierFree: false,
        barrierFree: { min: BARRIER_FREE_BOUNDS.min, max: BARRIER_FREE_BOUNDS.max },
      },
    });
  }
  const skiStyle = wantedSkiStyle(state);
  if (skiStyle) {
    advanced.push({
      label: fill(text.chip, { label: text.skiStyle, value: messages.tour.skiStyles[skiStyle] }),
      clear: { skiStyle: null },
    });
  }
  if (state.withReports) {
    advanced.push({ label: text.withReports, clear: { withReports: false } });
  }
  if (includesClosed(state)) {
    advanced.push({ label: text.withClosed, clear: { withClosed: false } });
  }
  // "Gut" is the default: only a looser limit counts as set.
  if (state.minWeather !== "good") {
    advanced.push({
      label: fill(text.chip, { label: messages.tour.weather, value: text.minRatings[state.minWeather] }),
      clear: { minWeather: "good" },
    });
  }
  if (state.minConditions !== "good") {
    advanced.push({
      label: fill(text.chip, { label: messages.tour.conditions, value: text.minRatings[state.minConditions] }),
      clear: { minConditions: "good" },
    });
  }
  return advanced;
}
