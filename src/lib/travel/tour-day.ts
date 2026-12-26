/**
 * A tour's travel by public transport on one day, without guessing how long the tour
 * takes: the shortest way to the start among the connections arriving by noon, plus the
 * shortest way back from the end among those leaving between 14:00 and shortly after
 * sunset there (the bounds come from the activity profile, `src/lib/activities.ts`).
 * Taking the shortest, not the earliest or latest, skips night trains and connections
 * with long waits. The user judges whether the tour fits between the two; the app only
 * says the day has both. A tour whose start or end has no stop or isn't known has no travel time:
 * the way there or back alone would look like all of it.
 */
import type { ActivityProfile } from "../activities";
import type { LonLat } from "../geo";
import { sunsetMinutes } from "../sun";
import type { Journey } from "./profile";
import type { TravelRow } from "./rows";
import type { TravelStop } from "./stop";

/** Where a tour can start or end, with the stops near it. */
interface AccessPoint {
  position: LonLat;
  stops: TravelStop[];
}

export interface TourAccess {
  routeType: "round-trip" | "traverse";
  /** A traverse only from the first access point to the last. */
  oneWay: boolean;
  /** Null when it isn't known which way a traverse goes; else its access points are in that order. */
  waypointOrder: readonly number[] | null;
  accessPoints: AccessPoint[];
}

/** One origin's journeys on one date: to every stop, and from every stop back. The way back gets home by 01:00. */
export interface TravelDay {
  /** YYYY-MM-DD. */
  date: string;
  out: TravelRow;
  back: TravelRow;
}

export interface TourTravel {
  startStop: TravelStop;
  endStop: TravelStop;
  /** Minutes in trains and buses: the shortest way there plus the shortest way back. */
  minutes: number;
  /** The shortest way there, from the origin to the start stop. */
  out: Journey;
  /** The shortest way back, from the end stop to the origin. */
  back: Journey;
  /** Connections there that arrive earlier than `out` (slower ones). */
  earlierOut: number;
  /** Connections back within the window that leave later than `back` (slower ones). */
  laterBack: number;
}

const length = (journey: Journey) => journey.arrival - journey.departure;

/**
 * The shortest journey. Among equally short ones, the earliest departure there and the
 * latest back, so the day keeps the most time between the two.
 */
function shortest(journeys: readonly Journey[], tie: "earliest" | "latest"): Journey | null {
  const better = (a: Journey, b: Journey) => {
    if (length(a) !== length(b)) {
      return length(a) < length(b);
    }
    return tie === "earliest" ? a.departure < b.departure : a.departure > b.departure;
  };
  let best: Journey | null = null;
  for (const journey of journeys) {
    if (best === null || better(journey, best)) {
      best = journey;
    }
  }
  return best;
}

/** The stops a tour can be done with, and the access point it ends at. */
type StopPair = [start: TravelStop, end: { stop: TravelStop; point: AccessPoint }];

const endsAt = (point: AccessPoint) => point.stops.map((stop) => ({ stop, point }));

function stopPairs({ routeType, oneWay, waypointOrder, accessPoints }: TourAccess): StopPair[] {
  if (routeType === "round-trip") {
    return accessPoints.flatMap(endsAt).map((end): StopPair => [end.stop, end]);
  }
  // The way the title, the waypoints, the ascent and the descent have it, also where it can be done either way.
  const directed = oneWay || waypointOrder !== null;
  return accessPoints.flatMap((start, i) =>
    accessPoints
      .filter((_, j) => (directed ? j > i : j !== i))
      .flatMap((end) => start.stops.flatMap((from) => endsAt(end).map((to): StopPair => [from, to]))),
  );
}

type TravelRules = ActivityProfile["travel"];

function pairTravel([start, end]: StopPair, travel: TravelDay, rules: TravelRules): TourTravel | null {
  const { arriveBy, leaveFrom, leaveByAfterSunset } = rules;
  const outs = (travel.out.get(start.id) ?? []).filter((journey) => journey.arrival <= arriveBy);
  const leaveBy = sunsetMinutes(travel.date, end.point.position) + leaveByAfterSunset;
  const backs = (travel.back.get(end.stop.id) ?? []).filter(
    (journey) => journey.departure >= leaveFrom && journey.departure <= leaveBy,
  );
  const out = shortest(outs, "earliest");
  const back = shortest(backs, "latest");
  if (!out || !back) {
    return null;
  }
  return {
    startStop: start,
    endStop: end.stop,
    minutes: length(out) + length(back),
    out,
    back,
    earlierOut: outs.filter((journey) => journey.arrival < out.arrival).length,
    laterBack: backs.filter((journey) => journey.departure > back.departure).length,
  };
}

/** The tour's travel that day with the least time in trains and buses, or null without a way there and back. */
export function tourTravel(tour: TourAccess, travel: TravelDay, rules: TravelRules): TourTravel | null {
  let best: TourTravel | null = null;
  for (const pair of stopPairs(tour)) {
    const candidate = pairTravel(pair, travel, rules);
    if (candidate !== null && (best === null || candidate.minutes < best.minutes)) {
      best = candidate;
    }
  }
  return best;
}
