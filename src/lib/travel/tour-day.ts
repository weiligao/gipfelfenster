/**
 * A tour's travel by public transport on one day, without guessing how long the tour
 * takes: the shortest way to the start among the connections arriving by noon, plus the
 * shortest way back from the end among those leaving between 14:00 and shortly after
 * sunset there (the bounds come from the activity profile, `src/lib/activities.ts`).
 * Taking the shortest, not the earliest or latest, skips night trains and connections
 * with long waits. The nearest stop counts, and the next one only where that one has no connection
 * then, not where it is merely faster. The user judges whether the tour fits between the two; the app only
 * says the day has both. A tour whose start or end has no stop or isn't known has no travel time:
 * the way there or back alone would look like all of it.
 */
import type { ActivityProfile } from "../activities";
import type { LonLat } from "../geo";
import { sunsetMinutes } from "../sun";
import { traverseEnds } from "../tours/ends";
import type { Journey } from "./profile";
import type { TravelRow } from "./rows";
import type { TravelStop } from "./stop";

/** Where a tour can start or end, with the stops near it, nearest first. */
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
  /** On a round trip another one than `startStop` where that one has no connection back. */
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

type Ends = [start: AccessPoint, end: AccessPoint];

/**
 * Where a tour can start, each with where it then ends. The later groups count only where none before has a
 * connection: a traverse goes from its first access point to its last, but one between can also be a place to start or end.
 */
function endPairs({ routeType, oneWay, waypointOrder, accessPoints }: TourAccess): Ends[][] {
  if (routeType === "round-trip") {
    return [accessPoints.map((point): Ends => [point, point])];
  }
  // The way the title, the waypoints, the ascent and the descent have it, also where it can be done either way.
  const directed = oneWay || waypointOrder !== null;
  const pairs = accessPoints.flatMap((start, i) =>
    accessPoints.filter((_, j) => (directed ? j > i : j !== i)).map((end): Ends => [start, end]),
  );
  const [start, end] = traverseEnds(accessPoints);
  return directed && start && end ? [[[start, end]], pairs] : [pairs];
}

type TravelRules = ActivityProfile["travel"];

/** The way there or back alone, with how many slower connections arrive earlier or leave later. */
export interface OneWay {
  stop: TravelStop;
  leg: Journey;
  others: number;
}

/** The shortest way to the nearest stop with a connection that arrives in time, or null without one. */
export function wayThere(stops: readonly TravelStop[], travel: TravelDay, { arriveBy }: TravelRules): OneWay | null {
  for (const stop of stops) {
    const outs = (travel.out.get(stop.id) ?? []).filter((journey) => journey.arrival <= arriveBy);
    const leg = shortest(outs, "earliest");
    if (leg) {
      return { stop, leg, others: outs.filter((journey) => journey.arrival < leg.arrival).length };
    }
  }
  return null;
}

/** The shortest way back from the nearest stop at `position` with a connection in the evening, or null without one. */
export function wayBack({ position, stops }: AccessPoint, travel: TravelDay, rules: TravelRules): OneWay | null {
  const { leaveFrom, leaveByAfterSunset } = rules;
  const leaveBy = sunsetMinutes(travel.date, position) + leaveByAfterSunset;
  for (const stop of stops) {
    const backs = (travel.back.get(stop.id) ?? []).filter(
      (journey) => journey.departure >= leaveFrom && journey.departure <= leaveBy,
    );
    const leg = shortest(backs, "latest");
    if (leg) {
      return { stop, leg, others: backs.filter((journey) => journey.departure > leg.departure).length };
    }
  }
  return null;
}

function pairTravel([start, end]: Ends, travel: TravelDay, rules: TravelRules): TourTravel | null {
  const out = wayThere(start.stops, travel, rules);
  const back = wayBack(end, travel, rules);
  if (!out || !back) {
    return null;
  }
  return {
    startStop: out.stop,
    endStop: back.stop,
    minutes: length(out.leg) + length(back.leg),
    out: out.leg,
    back: back.leg,
    earlierOut: out.others,
    laterBack: back.others,
  };
}

/** The tour's travel that day with the least time in trains and buses between its ends, or null without a way there and back. */
export function tourTravel(tour: TourAccess, travel: TravelDay, rules: TravelRules): TourTravel | null {
  for (const pairs of endPairs(tour)) {
    let best: TourTravel | null = null;
    for (const pair of pairs) {
      const candidate = pairTravel(pair, travel, rules);
      if (candidate !== null && (best === null || candidate.minutes < best.minutes)) {
        best = candidate;
      }
    }
    if (best) {
      return best;
    }
  }
  return null;
}
