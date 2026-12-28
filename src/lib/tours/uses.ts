import { distanceKm, type LonLat } from "../geo";
import type { Tour } from "./loaded";
import { isClimb } from "./tour";
import { knownTarget } from "./variants";

/** The ways a tour can be done, and between which places. What comes before and after it follows from them. */

/** The sources put the same place up to this far apart. */
const MAX_PLACE_KM = 0.15;
const MAX_PLACE_M = 30;

export interface Place {
  name: string;
  position: LonLat;
  elevationM: number | null;
}

export function samePlace(a: Place | null | undefined, b: Place): boolean {
  return (
    !!a &&
    (a.elevationM === null || b.elevationM === null || Math.abs(a.elevationM - b.elevationM) <= MAX_PLACE_M) &&
    distanceKm(a.position, b.position) <= MAX_PLACE_KM
  );
}

/** How a stage is done: all of it, only the way to its target or down from there, or against the direction it is described in. */
export type StageWay = "whole" | "up" | "down" | "reverse";

type End = Tour["accessPoints"][number];

export interface Use {
  way: StageWay;
  from: Place | null;
  to: Place | null;
  /** Where one can arrive or leave, with its stops; null at a target or where it isn't known. */
  start: End | null;
  end: End | null;
  ascentM: number | null;
  descentM: number | null;
}

/** The ways a tour can be done, the usual one first. */
export function usesOf(tour: Tour): Use[] {
  const { ascentM, descentM } = tour;
  const [start = null, end = null] = tour.accessPoints;
  const target = isClimb(tour.activity) ? null : knownTarget(tour);
  if (tour.routeType === "round-trip") {
    const whole: Use = { way: "whole", from: start, to: start, start, end: start, ascentM, descentM };
    return !target || !start || samePlace(start, target)
      ? [whole]
      : [
          whole,
          { way: "up", from: start, to: target, start, end: null, ascentM, descentM: 0 },
          { way: "down", from: target, to: start, start: null, end: start, ascentM: 0, descentM },
        ];
  }
  const forward: Use = { way: "whole", from: start, to: end ?? target, start, end, ascentM, descentM };
  return tour.oneWay || !end
    ? [forward]
    : [forward, { way: "reverse", from: end, to: start, start: end, end: start, ascentM: descentM, descentM: ascentM }];
}
