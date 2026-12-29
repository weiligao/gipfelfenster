import { journeyEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

/** Where a tour has a stop: at its start and its end, at one of them, or at none that is known. */
export const STOP_ENDS = ["both", "one", "none"] as const;
export type StopEnds = (typeof STOP_ENDS)[number];

const HIGH_PLACES: ReadonlySet<PointKind | null> = new Set(["summit", "pass", "hut"]);

/** Whether other tours go on from a start or end: a hut, summit or pass, unless its stop is right there. */
export const isOnTheWay = ({ kind, stopIsThere }: Pick<Tour["accessPoints"][number], "kind" | "stopIsThere">) =>
  HIGH_PLACES.has(kind) && !stopIsThere;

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
export function stopEnds(tour: Ends & Pick<Tour, "waypointOrder">): StopEnds {
  const near = journeyEnds(tour).filter((end) => end.stops.length > 0).length;
  if (near === 0) {
    return "none";
  }
  return tour.routeType === "round-trip" || near > 1 ? "both" : "one";
}
