import type { RouteType } from "./tour";

/**
 * Where a traverse starts and ends: its first and last access point, in the order one does it. Those between are
 * places it passes. Null where it isn't known.
 */
export function traverseEnds<T>(accessPoints: readonly T[]): [start: T | null, end: T | null] {
  return [accessPoints[0] ?? null, accessPoints.length > 1 ? (accessPoints.at(-1) ?? null) : null];
}

interface Way {
  routeType: RouteType;
  oneWay: boolean;
  /** Null when it isn't known in which order one does it. */
  waypointOrder: unknown;
}

/** Whether it is known which way a traverse goes: the way the title, the waypoints, the ascent and the descent have it. */
export const isDirected = ({ routeType, oneWay, waypointOrder }: Way) =>
  routeType === "traverse" && (oneWay || waypointOrder !== null);

/**
 * The access points a journey can go to or from: a directed traverse's two ends, not the places it passes between
 * them; else all, in any combination.
 */
export function journeyEnds<T>(tour: Way & { accessPoints: readonly T[] }): readonly T[] {
  return isDirected(tour) ? traverseEnds(tour.accessPoints).filter((end) => end !== null) : tour.accessPoints;
}
