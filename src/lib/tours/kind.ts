import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

/**
 * What a tour is for someone without a car: a day tour by public transport, a stage of a longer tour (a numbered
 * one of a signposted route, or it starts or ends at a hut, on a summit or on a pass without a stop there, or its
 * way down isn't drawn), or anything else. The first that applies, in this order.
 */
export const TOUR_KINDS = ["day", "stage", "other"] as const;
export type TourKind = (typeof TOUR_KINDS)[number];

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

/** Whether its start and its end are known and have a stop near them. */
function hasStops(tour: Ends): boolean {
  const near = tour.accessPoints.filter((end) => end.stops.length > 0).length;
  return near >= (tour.routeType === "round-trip" ? 1 : 2);
}

/** A page of a stage of a signposted route at SchweizMobil: the route's page, and the stage's number. */
export const STAGE_PAGE = /^(.*\/route-[^/]+)\/etappe-(\d+)$/;

/** `connected`: whether there is a connection that day; true on a day without travel times. */
export function tourKind(tour: Ends & Pick<Tour, "sources" | "alsoAt">, connected: boolean): TourKind {
  if (hasStops(tour) && connected) {
    return "day";
  }
  if ([...tour.sources, ...tour.alsoAt].some(({ url }) => STAGE_PAGE.test(url))) {
    return "stage";
  }
  if (hasStops(tour)) {
    return "other";
  }
  const isStage =
    unknownEnd(tour) === "descent" ||
    tour.accessPoints.some(({ remote, kind }) => remote !== null && HIGH_PLACES.has(kind));
  return isStage ? "stage" : "other";
}
