/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * Connection Scan Algorithm (Dibbelt, Pajor, Strasser, Wagner) over one service day:
 * - `earliestArrivals`: leaving given stops at given times, the earliest arrival at every stop;
 * - `latestDepartures`: to reach given stops by given times, the latest departure from every stop.
 *
 * Changing vehicles at a stop takes the stop's change time; staying on the same trip doesn't.
 * Walks (footpaths) are taken at most once between two vehicles and include the change.
 *
 * One scan answers one departure or arrival time. The pipeline uses the profile scan in
 * `profile.ts`, which answers all of them at once; these stay as the simple reference its
 * tests compare against.
 */
import type { Timetable } from "./timetable";

export const UNREACHABLE = 2 ** 30;

export interface StopTime {
  stop: number;
  time: number;
}

/** First connection departing at or after `time` (binary search). */
function firstDepartingAt(tt: Timetable, time: number): number {
  let lo = 0;
  let hi = tt.departure.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (tt.departure[mid]! < time) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

/** Earliest arrival at every stop, or UNREACHABLE. A source's own stop arrives at its time. */
export function earliestArrivals(tt: Timetable, sources: readonly StopTime[]): Int32Array {
  const arrival = new Int32Array(tt.stopCount).fill(UNREACHABLE);
  /** Earliest time a passenger at the stop can board a vehicle. */
  const ready = new Int32Array(tt.stopCount).fill(UNREACHABLE);
  /** Earliest time a vehicle drops a passenger at the stop: walks start from these. */
  const dropped = new Int32Array(tt.stopCount).fill(UNREACHABLE);
  const onTrip = new Uint8Array(tt.tripCount);
  const { walksFrom } = tt;

  const reach = (stop: number, time: number, boardAt: number): void => {
    if (time < arrival[stop]!) {
      arrival[stop] = time;
    }
    if (boardAt < ready[stop]!) {
      ready[stop] = boardAt;
    }
  };

  let start = UNREACHABLE;
  for (const { stop, time } of sources) {
    reach(stop, time, time);
    for (let w = walksFrom.start[stop]!; w < walksFrom.start[stop + 1]!; w++) {
      reach(walksFrom.stop[w]!, time + walksFrom.minutes[w]!, time + walksFrom.minutes[w]!);
    }
    start = Math.min(start, time);
  }

  for (let c = firstDepartingAt(tt, start); c < tt.departure.length; c++) {
    const trip = tt.trip[c]!;
    if (onTrip[trip] === 0) {
      if (tt.board[c] === 0 || ready[tt.from[c]!]! > tt.departure[c]!) {
        continue;
      }
      onTrip[trip] = 1;
    }
    const to = tt.to[c]!;
    const time = tt.arrival[c]!;
    if (tt.alight[c] === 0 || time >= dropped[to]!) {
      continue;
    }
    dropped[to] = time;
    reach(to, time, time + tt.change[to]!);
    for (let w = walksFrom.start[to]!; w < walksFrom.start[to + 1]!; w++) {
      reach(walksFrom.stop[w]!, time + walksFrom.minutes[w]!, time + walksFrom.minutes[w]!);
    }
  }
  return arrival;
}

/** Latest departure from every stop, or -UNREACHABLE. A target's own stop leaves at its time. */
export function latestDepartures(tt: Timetable, targets: readonly StopTime[]): Int32Array {
  const leave = new Int32Array(tt.stopCount).fill(-UNREACHABLE);
  /** Latest time a vehicle may drop a passenger at the stop. */
  const due = new Int32Array(tt.stopCount).fill(-UNREACHABLE);
  /** Latest time a passenger may board at the stop: walks end at these. */
  const boarded = new Int32Array(tt.stopCount).fill(-UNREACHABLE);
  const tripMakesIt = new Uint8Array(tt.tripCount);
  const { walksTo } = tt;

  const reach = (stop: number, time: number, dropBy: number): void => {
    if (time > leave[stop]!) {
      leave[stop] = time;
    }
    if (dropBy > due[stop]!) {
      due[stop] = dropBy;
    }
  };

  let end = -UNREACHABLE;
  for (const { stop, time } of targets) {
    reach(stop, time, time);
    for (let w = walksTo.start[stop]!; w < walksTo.start[stop + 1]!; w++) {
      reach(walksTo.stop[w]!, time - walksTo.minutes[w]!, time - walksTo.minutes[w]!);
    }
    end = Math.max(end, time);
  }

  for (const c of tt.byArrivalDesc) {
    if (tt.arrival[c]! > end) {
      continue;
    }
    const trip = tt.trip[c]!;
    if (tripMakesIt[trip] === 0) {
      if (tt.alight[c] === 0 || tt.arrival[c]! > due[tt.to[c]!]!) {
        continue;
      }
      tripMakesIt[trip] = 1;
    }
    const from = tt.from[c]!;
    const time = tt.departure[c]!;
    if (tt.board[c] === 0 || time <= boarded[from]!) {
      continue;
    }
    boarded[from] = time;
    reach(from, time, time - tt.change[from]!);
    for (let w = walksTo.start[from]!; w < walksTo.start[from + 1]!; w++) {
      reach(walksTo.stop[w]!, time - walksTo.minutes[w]!, time - walksTo.minutes[w]!);
    }
  }
  return leave;
}
