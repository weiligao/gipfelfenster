/**
 * One tour's day by public transport: the start and end stops to use, and the timeline
 * from `planDay`. A round trip goes out and back from the same stop; a traverse starts
 * at one access point and ends at another, tried in both directions. Of all candidates,
 * the one home earliest wins (`bestDay`).
 */
import type { TravelRow } from "./rows";
import type { LinkStop } from "./sbb-link";
import { bestDay, planDay, type Day, type DayLimits, type TourTimes } from "./timeline";

/** Where a tour can start or end, with the stops near it. */
interface AccessPoint {
  stops: LinkStop[];
}

export interface TourAccess {
  routeType: "round-trip" | "traverse";
  accessPoints: AccessPoint[];
}

/** One origin's journeys on one date: to every stop, and from every stop back. */
export interface TravelDay {
  out: TravelRow;
  back: TravelRow;
}

export interface TourDay extends Day {
  startStop: LinkStop;
  endStop: LinkStop;
}

/** Start and end stop pairs a tour can be done with. */
function stopPairs(tour: TourAccess): [LinkStop, LinkStop][] {
  if (tour.routeType === "round-trip") {
    return tour.accessPoints.flatMap((point) => point.stops.map((stop): [LinkStop, LinkStop] => [stop, stop]));
  }
  return tour.accessPoints.flatMap((start, i) =>
    tour.accessPoints
      .filter((_, j) => j !== i)
      .flatMap((end) => start.stops.flatMap((from) => end.stops.map((to): [LinkStop, LinkStop] => [from, to]))),
  );
}

/** The best day for a tour, or null if no stop of it can be reached. */
export function planTourDay(
  tour: TourAccess,
  travel: TravelDay,
  times: TourTimes | null,
  limits: DayLimits,
): TourDay | null {
  const days = stopPairs(tour).map(([startStop, endStop]): TourDay | null => {
    const day = planDay(travel.out.get(startStop.id) ?? [], travel.back.get(endStop.id) ?? [], times, limits);
    return day === null ? null : { ...day, startStop, endStop };
  });
  return bestDay(days);
}
