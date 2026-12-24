/**
 * A tour's travel by public transport on one day, without guessing how long the tour
 * takes: the shortest way to the start among the connections arriving by noon, plus the
 * shortest way back from the end among those leaving between 14:00 and shortly after
 * sunset there (the bounds come from the activity profile, `src/lib/activities.ts`).
 * Taking the shortest, not the earliest or latest, skips night trains and connections
 * with long waits. The user judges whether the tour fits between the two; the app only
 * says the day has both.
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

type StopPair = [start: TravelStop, end: TravelStop, endPoint: AccessPoint];

/** Start and end stop pairs a tour can be done with, and the access point it ends at. */
function stopPairs(tour: TourAccess): StopPair[] {
  if (tour.routeType === "round-trip") {
    return tour.accessPoints.flatMap((point) => point.stops.map((stop): StopPair => [stop, stop, point]));
  }
  return tour.accessPoints.flatMap((start, i) =>
    tour.accessPoints
      .filter((_, j) => (tour.oneWay ? j > i : j !== i))
      .flatMap((end) => start.stops.flatMap((from) => end.stops.map((to): StopPair => [from, to, end]))),
  );
}

type TravelRules = ActivityProfile["travel"];

function pairTravel(
  [startStop, endStop, endPoint]: StopPair,
  travel: TravelDay,
  rules: TravelRules,
): TourTravel | null {
  const { arriveBy, leaveFrom, leaveByAfterSunset } = rules;
  const leaveBy = sunsetMinutes(travel.date, endPoint.position) + leaveByAfterSunset;
  const out = travel.out.get(startStop.id) ?? [];
  const back = travel.back.get(endStop.id) ?? [];
  const outs = out.filter((journey) => journey.arrival <= arriveBy);
  const backs = back.filter((journey) => journey.departure >= leaveFrom && journey.departure <= leaveBy);
  const there = shortest(outs, "earliest");
  const home = shortest(backs, "latest");
  if (there === null || home === null) {
    return null;
  }
  return {
    startStop,
    endStop,
    minutes: length(there) + length(home),
    out: there,
    back: home,
    earlierOut: outs.filter((journey) => journey.arrival < there.arrival).length,
    laterBack: backs.filter((journey) => journey.departure > home.departure).length,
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
