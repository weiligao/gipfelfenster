import type { Tour } from "./loaded";
import { TOUR_SOURCES, type TourSource } from "./sources";

/**
 * A temporary filter for checking the imports by hand: tours without a line, tours merged from
 * several entries, and tours with variants. Goes with its chips, its URL parameters and `Tour.hasLine` once that is done
 * (docs/ROADMAP.md).
 */
const CHECKS = {
  line: (tour) => !tour.hasLine,
  merged: (tour) => tour.alsoAt.length > 0,
  variants: (tour, withVariants) => withVariants.has(tour.id),
} satisfies Record<string, (tour: Tour, withVariants: ReadonlySet<number>) => boolean>;

export type DataCheck = keyof typeof CHECKS;
export const DATA_CHECKS = Object.keys(CHECKS) as DataCheck[];
export const CHECK_SOURCES = Object.keys(TOUR_SOURCES) as TourSource[];

/** Whether any of `checks` applies to the tour and one of `sources` has it; an empty list asks nothing. */
export function passesCheck(
  tour: Tour,
  checks: readonly DataCheck[],
  sources: readonly TourSource[],
  withVariants: ReadonlySet<number>,
): boolean {
  return (
    (checks.length === 0 || checks.some((check) => CHECKS[check](tour, withVariants))) &&
    (sources.length === 0 || [...tour.sources, ...tour.alsoAt].some(({ source }) => sources.includes(source)))
  );
}
