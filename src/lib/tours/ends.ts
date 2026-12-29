import { journeyEnds } from "./journey-ends";
import type { Tour } from "./loaded";

/** Where a tour has a stop: at its start and its end, at one of them, or at none that is known. */
export const STOP_ENDS = ["both", "one", "none"] as const;
export type StopEnds = (typeof STOP_ENDS)[number];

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
