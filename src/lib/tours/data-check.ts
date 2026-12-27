import { unknownEnd } from "./kind";
import type { Tour } from "./loaded";
import { TOUR_SOURCES, type TourSource } from "./sources";
import { areVariants } from "./variants";

/**
 * A temporary filter for checking the imports by hand: tours that lack a value, tours merged from
 * several entries, and tours with variants. Goes with its chips, its URL parameters and `Tour.hasLine` once that is done
 * (docs/ROADMAP.md).
 */
const CHECKS = {
  stop: (tour) => tour.accessPoints.some(({ remote }) => remote !== null),
  end: (tour) => unknownEnd(tour) !== null,
  grade: (tour) => tour.grade === null,
  ascent: (tour) => tour.ascentM === null,
  descent: (tour) => tour.descentM === null,
  line: (tour) => !tour.hasLine,
  merged: (tour) => tour.alsoAt.length > 0,
  variants: (tour, tours) => tours.some((other) => areVariants(tour, other)),
} satisfies Record<string, (tour: Tour, tours: readonly Tour[]) => boolean>;

export type DataCheck = keyof typeof CHECKS;
export const DATA_CHECKS = Object.keys(CHECKS) as DataCheck[];
export const CHECK_SOURCES = Object.keys(TOUR_SOURCES) as TourSource[];

/** Whether any of `checks` applies to the tour and one of `sources` has it; an empty list asks nothing. */
export function passesCheck(
  tour: Tour,
  checks: readonly DataCheck[],
  sources: readonly TourSource[],
  tours: readonly Tour[],
): boolean {
  return (
    (checks.length === 0 || checks.some((check) => CHECKS[check](tour, tours))) &&
    (sources.length === 0 || [...tour.sources, ...tour.alsoAt].some(({ source }) => sources.includes(source)))
  );
}
