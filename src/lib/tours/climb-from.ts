import type { ClimbOrigin } from "./imported";
import type { Tour } from "./loaded";

/**
 * Many tours on Camptocamp state the ascent from higher up than where one gets out of the bus: from a hut, the end of
 * a road or the top of a lift. The value stays as stated, and a note next to it says from where it is counted.
 */

/** For the note next to an ascent that is counted from elsewhere. */
export interface ClimbNote extends ClimbOrigin {
  /** Where the tour starts here. */
  start: { name: string; elevationM: number };
  /** Whether the descent is counted back to there as well. */
  withDescent: boolean;
}

/** An ascent this much below the way from the start to the highest point is counted from elsewhere. */
const MIN_GAP_M = 150;
const MIN_GAP_SHARE = 0.2;
/** Up and down between the same places. */
const SAME_CLIMB_M = 100;

export function isCountedFromElsewhere(ascentM: number, topM: number, startM: number): boolean {
  const climb = topM - startM;
  return climb - ascentM > MIN_GAP_M && ascentM < (1 - MIN_GAP_SHARE) * climb;
}

/** Null when the ascent fits the start: a traverse's first end where its direction is known, else the highest of several. Only Camptocamp's leave the first part out. */
export function climbNote(tour: Tour): ClimbNote | null {
  const { ascentM, descentM, highestPointM } = tour;
  const isDirected = tour.routeType === "traverse" && tour.waypointOrder !== null;
  // `loadTours` puts a traverse's ends in its direction.
  const [start] = (isDirected ? tour.accessPoints.slice(0, 1) : tour.accessPoints)
    .flatMap(({ name, elevationM }) => (elevationM === null ? [] : [{ name, elevationM }]))
    .sort((a, b) => b.elevationM - a.elevationM);
  if (
    tour.sources[0].source !== "camptocamp" ||
    ascentM === null ||
    highestPointM === null ||
    !start ||
    !isCountedFromElsewhere(ascentM, highestPointM, start.elevationM)
  ) {
    return null;
  }
  return {
    ...(tour.climbFrom ?? { elevationM: null, name: null, withLift: false }),
    start,
    withDescent: tour.routeType === "round-trip" && descentM !== null && Math.abs(descentM - ascentM) <= SAME_CLIMB_M,
  };
}
