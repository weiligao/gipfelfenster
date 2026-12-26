import { unknownEnd } from "./kind";
import type { Tour } from "./loaded";
import { sacTarget } from "./sac";
import { TOUR_SOURCES, type TourSource } from "./sources";

/**
 * A temporary filter for checking the imports by hand: tours that lack a value, tours merged from
 * several entries, and tours with other routes to the same target. Goes with its chips, its URL parameters and `Tour.hasLine` once that is done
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
  variants: (tour, shared) => shared.has(targetOf(tour)),
} satisfies Record<string, (tour: Tour, shared: SharedTargets) => boolean>;

type SharedTargets = ReadonlySet<number | null>;
const targetOf = (tour: Tour) => sacTarget(tour.sources[0].url);

/** The SAC's targets that several tours of the activity lead to: these tours link each other as "more routes". */
export function sharedTargets(tours: readonly Tour[], activity: Tour["activity"]): SharedTargets {
  const seen = new Set<number>();
  const shared = new Set<number>();
  for (const tour of tours) {
    const target = tour.activity === activity ? targetOf(tour) : null;
    if (target !== null) {
      (seen.has(target) ? shared : seen).add(target);
    }
  }
  return shared;
}

export type DataCheck = keyof typeof CHECKS;
export const DATA_CHECKS = Object.keys(CHECKS) as DataCheck[];
export const CHECK_SOURCES = Object.keys(TOUR_SOURCES) as TourSource[];

/** Whether any of `checks` applies to the tour and one of `sources` has it; an empty list asks nothing. */
export function passesCheck(
  tour: Tour,
  checks: readonly DataCheck[],
  sources: readonly TourSource[],
  shared: SharedTargets,
): boolean {
  return (
    (checks.length === 0 || checks.some((check) => CHECKS[check](tour, shared))) &&
    (sources.length === 0 || [...tour.sources, ...tour.alsoAt].some(({ source }) => sources.includes(source)))
  );
}
