import { gradeIn } from "@/lib/grades";
import type { Locale } from "@/lib/i18n";
import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import {
  CLIMB_BOUNDS,
  DEFAULT_STOPS,
  gradeBounds,
  gradesOf,
  hasGrades,
  isDefault,
  TRAVEL_BOUNDS,
  type GradedActivity,
  type RangeBounds,
} from "@/lib/tour-search";
import type { FilterState, Span } from "../useFilterState";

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
export function gradeLabels(activity: GradedActivity, locale: Locale) {
  const grades = gradesOf(activity).map(({ label }) => gradeIn(locale, label));
  return { grades, format: (place: number) => grades[place - 1] ?? "" };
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
  if (!hasGrades(activity)) {
    return chips;
  }
  const grade = state.grades[activity];
  const bounds = gradeBounds(activity);
  if (isLimited(grade, bounds)) {
    chips.push({
      label: fill(text.chip, {
        label: text.grade,
        value: rangeSummary(grade, bounds, gradeLabels(activity, messages.locale).format, text),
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
  // Only a choice other than the default counts as set.
  if (!isDefault(state.stops, DEFAULT_STOPS)) {
    advanced.push({
      label: fill(text.chip, {
        label: text.stops,
        value: state.stops.map((ends) => text.stopEnds[ends]).join(", ") || text.any,
      }),
      clear: { stops: [...DEFAULT_STOPS] },
    });
  }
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
  if (state.withReports) {
    advanced.push({ label: text.withReports, clear: { withReports: false } });
  }
  for (const check of state.checks) {
    advanced.push({ label: text.checks[check], clear: { checks: state.checks.filter((other) => other !== check) } });
  }
  for (const source of state.sources) {
    advanced.push({
      label: fill(text.chip, { label: text.source, value: text.sources[source] }),
      clear: { sources: state.sources.filter((other) => other !== source) },
    });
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
