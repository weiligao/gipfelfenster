/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * All useful connections of one day between an origin and every stop, in both directions.
 * A connection is kept only if no other one leaves later and arrives no later (Pareto
 * optimal): a 04:30 that arrives at the same time as the 05:40 is dropped.
 */
import { UNREACHABLE, earliestArrivals, latestDepartures } from "./scan";
import type { Timetable } from "./timetable";

/** One way between two stops: leaves at `departure`, arrives at `arrival` (minutes). */
export interface Journey {
  departure: number;
  arrival: number;
}

export interface Window {
  /** First minute considered, inclusive. */
  from: number;
  /** Last minute considered, inclusive. */
  to: number;
}

/** Journeys per stop index, sorted by departure. Stops with none are left out. */
export type Profile = Map<number, Journey[]>;

/** The scan times: every moment someone at the origin can set off, or arrive home. */
function boundaryTimes(tt: Timetable, origin: number, window: Window, direction: "out" | "back"): number[] {
  const times = new Set<number>();
  const walks = direction === "out" ? tt.walksFrom : tt.walksTo;
  /** Origin stop and the stops a walk away, with the walk's minutes. */
  const near = new Map<number, number>([[origin, 0]]);
  for (let w = walks.start[origin]!; w < walks.start[origin + 1]!; w++) {
    near.set(walks.stop[w]!, Math.min(near.get(walks.stop[w]!) ?? UNREACHABLE, walks.minutes[w]!));
  }
  for (let c = 0; c < tt.departure.length; c++) {
    if (direction === "out") {
      const walk = near.get(tt.from[c]!);
      const time = tt.departure[c]! - (walk ?? 0);
      if (walk !== undefined && tt.board[c] === 1 && time >= window.from && time <= window.to) {
        times.add(time);
      }
    } else {
      const walk = near.get(tt.to[c]!);
      const time = tt.arrival[c]! + (walk ?? 0);
      if (walk !== undefined && tt.alight[c] === 1 && time >= window.from && time <= window.to) {
        times.add(time);
      }
    }
  }
  return [...times].sort((a, b) => a - b);
}

/** Leaving the origin within the window: when you arrive at each wanted stop. */
export function outboundProfile(tt: Timetable, origin: number, window: Window, stops: readonly number[]): Profile {
  const profile: Profile = new Map();
  for (const departure of boundaryTimes(tt, origin, window, "out")) {
    const arrival = earliestArrivals(tt, [{ stop: origin, time: departure }]);
    for (const stop of stops) {
      const at = arrival[stop]!;
      if (stop === origin || at === UNREACHABLE) {
        continue;
      }
      const journeys = profile.get(stop) ?? [];
      // Departures come in ascending order and arrivals can't get earlier: a later
      // departure with the same arrival replaces the earlier one.
      const last = journeys.at(-1);
      if (last?.arrival === at) {
        journeys.pop();
      }
      journeys.push({ departure, arrival: at });
      profile.set(stop, journeys);
    }
  }
  return profile;
}

/** Arriving at the origin within the window: when you have to leave each wanted stop. */
export function returnProfile(tt: Timetable, origin: number, window: Window, stops: readonly number[]): Profile {
  const profile: Profile = new Map();
  for (const arrival of boundaryTimes(tt, origin, window, "back")) {
    const leave = latestDepartures(tt, [{ stop: origin, time: arrival }]);
    for (const stop of stops) {
      const at = leave[stop]!;
      if (stop === origin || at === -UNREACHABLE) {
        continue;
      }
      const journeys = profile.get(stop) ?? [];
      // Arrivals come in ascending order: an earlier arrival with the same departure wins.
      if (journeys.at(-1)?.departure === at) {
        continue;
      }
      journeys.push({ departure: at, arrival });
      profile.set(stop, journeys);
    }
  }
  return profile;
}
