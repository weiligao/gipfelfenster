import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { ASCENT_BOUNDS, DEFAULT_DAYS, DEFAULT_STOPS, isDefault, type RangeBounds } from "@/lib/tour-search";
import { daysChoice } from "../tour-texts";
import type { FilterState, Span } from "../useFilterState";

export function rangeSummary(
  value: Span,
  bounds: RangeBounds,
  format: (n: number) => string,
  text: Messages["filters"],
) {
  const low = value.min > bounds.min;
  const high = value.max < bounds.max;
  if (low && high) {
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

/** What is set behind "Erweiterte Filter", each with the change that clears it. */
export function advancedChips(state: FilterState, messages: Messages) {
  const text = messages.filters;
  const meters = (value: number) => fill(text.metersUnit, { value: formatNumber(value, messages.intlLocale) });
  const advanced: { label: string; clear: Partial<FilterState> }[] = [];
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
  if (!isDefault(state.days, DEFAULT_DAYS)) {
    advanced.push({
      label: fill(text.chip, {
        label: text.days,
        value: state.days.map((count) => daysChoice(count, messages)).join(", ") || text.any,
      }),
      clear: { days: [...DEFAULT_DAYS] },
    });
  }
  for (const type of state.routeTypes) {
    advanced.push({
      label: messages.tour.routeTypes[type],
      clear: { routeTypes: state.routeTypes.filter((other) => other !== type) },
    });
  }
  if (state.ascentM.min > ASCENT_BOUNDS.min || state.ascentM.max < ASCENT_BOUNDS.max) {
    advanced.push({
      label: fill(text.chip, {
        label: text.ascent,
        value: rangeSummary(state.ascentM, ASCENT_BOUNDS, meters, text),
      }),
      clear: { ascentM: { min: ASCENT_BOUNDS.min, max: ASCENT_BOUNDS.max } },
    });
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
