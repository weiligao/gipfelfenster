import type { Sourced } from "../sourced";
import { STOP_THERE_M } from "../tours/imported";
import { TRAVEL_SOURCE, WALK_SOURCE } from "../tours/sources";

/** How far a stop is from a tour's start or end, as stored: on foot, or in a straight line where there is no path. */
export interface StopDistance {
  placeId: number;
  stopId: string;
  distanceM: number;
  /** From the place to the stop; null for a straight line. */
  climb: { ascentM: number; descentM: number } | null;
}

/** The walk between a stop and where a tour starts or ends, in the direction one goes. */
export type StopWalk = Pick<StopDistance, "distanceM" | "climb">;

export interface StopDistances {
  distances: readonly StopDistance[];
  /** When the walks were computed (ISO). */
  asOf: string;
}

/** The walk from the stop to a tour's start, or from its end to the stop; null where the stop is right there. */
export function stopWalk(
  walks: StopDistances | null,
  placeId: number,
  stopId: string,
  direction: "from-stop" | "to-stop",
): Sourced<StopWalk> | null {
  const found = walks?.distances.find((walk) => walk.placeId === placeId && walk.stopId === stopId);
  if (!walks || !found || found.distanceM <= STOP_THERE_M) {
    return null;
  }
  const { distanceM, climb } = found;
  const { name, url, license } = climb ? WALK_SOURCE : TRAVEL_SOURCE;
  return {
    value: {
      distanceM,
      climb: climb && direction === "from-stop" ? { ascentM: climb.descentM, descentM: climb.ascentM } : climb,
    },
    source: { name, url },
    license,
    asOf: walks.asOf,
    method: "calculated",
  };
}
