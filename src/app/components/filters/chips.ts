import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { ASCENT_BOUNDS, type RangeBounds } from "@/lib/tour-search";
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
  for (const type of state.routeTypes) {
    advanced.push({
      label: messages.tour.routeTypes[type],
      clear: { routeTypes: state.routeTypes.filter((other) => other !== type) },
    });
  }
  if (state.ascentM.min > ASCENT_BOUNDS.min || state.ascentM.max < ASCENT_BOUNDS.max) {
    advanced.push({
      label: `${text.ascent} ${rangeSummary(state.ascentM, ASCENT_BOUNDS, meters, text)}`,
      clear: { ascentM: { min: ASCENT_BOUNDS.min, max: ASCENT_BOUNDS.max } },
    });
  }
  if (!state.hideUnknown) {
    advanced.push({ label: text.showUnknown, clear: { hideUnknown: true } });
  }
  if (state.withReports) {
    advanced.push({ label: text.withReports, clear: { withReports: false } });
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
