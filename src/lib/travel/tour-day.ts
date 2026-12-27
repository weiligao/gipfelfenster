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

/** The way there or back alone, with how many slower connections arrive earlier or leave later. */
export interface OneWay {
  stop: TravelStop;
  leg: Journey;
  others: number;
}

function shorter(a: OneWay | null, b: OneWay | null): OneWay | null {
  return a && (!b || length(a.leg) <= length(b.leg)) ? a : b;
}

/** The shortest way to one of the stops, or null without a connection that arrives in time. */
export function wayThere(stops: readonly TravelStop[], travel: TravelDay, { arriveBy }: TravelRules): OneWay | null {
  return stops
    .map((stop): OneWay | null => {
      const outs = (travel.out.get(stop.id) ?? []).filter((journey) => journey.arrival <= arriveBy);
      const leg = shortest(outs, "earliest");
      return leg && { stop, leg, others: outs.filter((journey) => journey.arrival < leg.arrival).length };
    })
    .reduce(shorter, null);
}

/** The shortest way back from one of the stops at `position`, or null without a connection in the evening. */
export function wayBack({ position, stops }: AccessPoint, travel: TravelDay, rules: TravelRules): OneWay | null {
  const { leaveFrom, leaveByAfterSunset } = rules;
  const leaveBy = sunsetMinutes(travel.date, position) + leaveByAfterSunset;
  return stops
    .map((stop): OneWay | null => {
      const backs = (travel.back.get(stop.id) ?? []).filter(
        (journey) => journey.departure >= leaveFrom && journey.departure <= leaveBy,
      );
      const leg = shortest(backs, "latest");
      return leg && { stop, leg, others: backs.filter((journey) => journey.departure > leg.departure).length };
    })
    .reduce(shorter, null);
}

function pairTravel([start, end]: StopPair, travel: TravelDay, rules: TravelRules): TourTravel | null {
  const out = wayThere([start], travel, rules);
  const back = wayBack({ ...end.point, stops: [end.stop] }, travel, rules);
  if (!out || !back) {
    return null;
  }
  return {
    startStop: start,
    endStop: end.stop,
    minutes: length(out.leg) + length(back.leg),
    out: out.leg,
    back: back.leg,
    earlierOut: out.others,
    laterBack: back.others,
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
