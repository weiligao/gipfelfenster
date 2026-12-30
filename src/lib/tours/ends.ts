import { journeyEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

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

/** Whether a tour has a stop at its start and its end. Doesn't depend on the day: a stop counts also when nothing runs. */
export function hasStops(tour: Ends & Pick<Tour, "waypointOrder">): boolean {
  const near = journeyEnds(tour).filter((end) => end.stops.length > 0).length;
  return near > 1 || (near === 1 && tour.routeType === "round-trip");
}
