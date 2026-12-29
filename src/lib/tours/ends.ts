import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

/** Where a tour has a stop: at its start and its end, at one of them, or at none that is known. */
export const STOP_ENDS = ["both", "one", "none"] as const;
export type StopEnds = (typeof STOP_ENDS)[number];

/** Where a tour can start or end that one reaches on foot, by another tour. */
export const HIGH_PLACES: ReadonlySet<PointKind | null> = new Set(["summit", "pass", "hut"]);

/**
 * A stop farther from a hut, summit or pass than this is another place, mostly far below it: of 300 such ends
 * more than 150 m of elevation from their stop, 297 are farther (December 2026).
 */
export const MAX_STOP_AT_HIGH_PLACE_M = 500;

/** Whether the nearest stop, `distanceM` away, serves a start or end of this kind. */
export function servesEnd(kind: PointKind | null, distanceM: number | null): boolean {
  return !HIGH_PLACES.has(kind) || distanceM === null || distanceM <= MAX_STOP_AT_HIGH_PLACE_M;
}

/**
 * Where a traverse starts and ends: its first and last access point, in the order one does it. Those between are
 * places it passes. Null where it isn't known.
 */
export function traverseEnds<T>(accessPoints: readonly T[]): [start: T | null, end: T | null] {
  return [accessPoints[0] ?? null, accessPoints.length > 1 ? (accessPoints.at(-1) ?? null) : null];
}

type Ends = Pick<Tour, "routeType" | "oneWay" | "accessPoints">;

/** What isn't known of where a tour starts and ends; "descent": it goes up one way and the way down isn't drawn. */
export type UnknownEnd = "start" | "end" | "descent";

export function unknownEnd({ routeType, oneWay, accessPoints }: Ends): UnknownEnd | null {
  if (accessPoints.length === 0) {
    return "start";
  }
  if (routeType === "round-trip" || accessPoints.length > 1) {
    return null;
  }
  return oneWay ? "descent" : "end";
}

/** Doesn't depend on the day: a stop counts also when nothing runs that day. */
export function stopEnds({ routeType, accessPoints }: Ends): StopEnds {
  const near = accessPoints.filter((end) => end.stops.length > 0).length;
  if (near === 0) {
    return "none";
  }
  return routeType === "round-trip" || near > 1 ? "both" : "one";
}
