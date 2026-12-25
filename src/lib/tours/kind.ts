import type { Tour } from "./loaded";

/**
 * What a tour is for someone without a car: a day tour by public transport, a stage of a longer tour
 * (it starts or ends at a hut or on a summit), or anything else. The first that applies, in this order:
 * stage, day, other.
 */
export const TOUR_KINDS = ["day", "stage", "other"] as const;
export type TourKind = (typeof TOUR_KINDS)[number];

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

/** Whether there is a stop near every end one needs: the start alone where the descent isn't drawn. */
function hasStops(tour: Ends): boolean {
  const near = tour.accessPoints.filter((end) => end.stops.length > 0).length;
  return near >= (tour.routeType === "round-trip" || unknownEnd(tour) === "descent" ? 1 : 2);
}

/** `connected`: whether there is a connection that day; true on a day without travel times. */
export function tourKind(tour: Ends, connected: boolean): TourKind {
  if (hasStops(tour)) {
    return connected ? "day" : "other";
  }
  return tour.accessPoints.some(({ remote, kind }) => remote !== null && (kind === "hut" || kind === "summit"))
    ? "stage"
    : "other";
}
