/**
 * A tour's travel by public transport on one day, without guessing how long the tour
 * takes: the shortest way to the start among the connections arriving by noon, plus the
 * shortest way back from the end among those leaving from noon. Taking the shortest, not
 * the earliest or latest, skips night trains and connections with long waits. The user
 * judges whether the tour fits between the two; the app only says the day has both.
 */
import type { Journey } from "./profile";
import type { TravelRow } from "./rows";
import type { TravelStop } from "./stop";

/** Connections there count if they arrive by this time (minutes after midnight). */
const ARRIVE_BY = 12 * 60;
/** Connections back count if they leave from this time on. */
const LEAVE_FROM = 12 * 60;

/** Where a tour can start or end, with the stops near it. */
interface AccessPoint {
  stops: TravelStop[];
}

export interface TourAccess {
  routeType: "round-trip" | "traverse";
  accessPoints: AccessPoint[];
}

/** One origin's journeys on one date: to every stop, and from every stop back. The way back gets home by 01:00. */
export interface TravelDay {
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
  /** The earliest arrival at the start stop that day. */
  firstArrival: number;
  /** The latest departure from the end stop that still gets home that night. */
  lastDeparture: number;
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

/** Start and end stop pairs a tour can be done with. */
function stopPairs(tour: TourAccess): [TravelStop, TravelStop][] {
  if (tour.routeType === "round-trip") {
    return tour.accessPoints.flatMap((point) => point.stops.map((stop): [TravelStop, TravelStop] => [stop, stop]));
  }
  return tour.accessPoints.flatMap((start, i) =>
    tour.accessPoints
      .filter((_, j) => j !== i)
      .flatMap((end) => start.stops.flatMap((from) => end.stops.map((to): [TravelStop, TravelStop] => [from, to]))),
  );
}

function pairTravel(startStop: TravelStop, endStop: TravelStop, travel: TravelDay): TourTravel | null {
  const out = travel.out.get(startStop.id) ?? [];
  const back = travel.back.get(endStop.id) ?? [];
  const there = shortest(
    out.filter((journey) => journey.arrival <= ARRIVE_BY),
    "earliest",
  );
  const home = shortest(
    back.filter((journey) => journey.departure >= LEAVE_FROM),
    "latest",
  );
  if (there === null || home === null) {
    return null;
  }
  return {
    startStop,
    endStop,
    minutes: length(there) + length(home),
    out: there,
    back: home,
    firstArrival: Math.min(...out.map((journey) => journey.arrival)),
    lastDeparture: Math.max(...back.map((journey) => journey.departure)),
  };
}

/** The tour's travel that day with the least time in trains and buses, or null without a way there and back. */
export function tourTravel(tour: TourAccess, travel: TravelDay): TourTravel | null {
  let best: TourTravel | null = null;
  for (const [start, end] of stopPairs(tour)) {
    const candidate = pairTravel(start, end, travel);
    if (candidate !== null && (best === null || candidate.minutes < best.minutes)) {
      best = candidate;
    }
  }
  return best;
}
