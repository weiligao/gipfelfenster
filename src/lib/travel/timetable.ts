/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * A compact timetable for one service day, the input of the connection scans in `profile.ts`
 * and `scan.ts` (see docs/ARCHITECTURE.md, "Travel times"). The travel-time pipeline builds it from the
 * Swiss GTFS feed; tests build small ones by hand.
 *
 * Stops are numbered 0…stopCount-1. Times are minutes after midnight of the service day and
 * may pass 24:00 (a trip leaving at 23:50 arrives at 24:20).
 */

/** One vehicle moving from one stop to the next without stopping in between. */
export interface Connection {
  from: number;
  to: number;
  departure: number;
  arrival: number;
  /** The trip this connection belongs to: staying on board needs no change time. */
  trip: number;
  /** False where passengers may not board at `from` (GTFS `pickup_type` 1). */
  board?: boolean;
  /** False where passengers may not get off at `to` (GTFS `drop_off_type` 1). */
  alight?: boolean;
  /** The trip's notes on taking a bike (`BIKE_NOTE`); the same on all its connections. */
  notes?: number;
}

/** A walk between two stops, in minutes, including the time to find the platform. */
interface Footpath {
  from: number;
  to: number;
  minutes: number;
}

export interface TimetableInput {
  stopCount: number;
  connections: readonly Connection[];
  footpaths?: readonly Footpath[];
  /** Minutes needed to change vehicles at each stop; missing stops use `defaultChange`. */
  changeMinutes?: ReadonlyMap<number, number>;
  defaultChange?: number;
}

/** Footpaths as compressed rows: the paths of stop s are `start[s]`…`start[s + 1] - 1`. */
interface FootpathIndex {
  start: Int32Array;
  stop: Int32Array;
  minutes: Int32Array;
}

export interface Timetable {
  stopCount: number;
  tripCount: number;
  /** Connections sorted by departure, then arrival. */
  from: Int32Array;
  to: Int32Array;
  departure: Int32Array;
  arrival: Int32Array;
  trip: Int32Array;
  /** Per trip, its notes on taking a bike (`BIKE_NOTE`); all 0 in a timetable without bikes. */
  tripNotes: Uint8Array;
  board: Uint8Array;
  alight: Uint8Array;
  /** Connection indices sorted by arrival, latest first: the order of the reverse scan. */
  byArrivalDesc: Int32Array;
  change: Int32Array;
  /** Walks leaving each stop. */
  walksFrom: FootpathIndex;
  /** Walks arriving at each stop. */
  walksTo: FootpathIndex;
}

/** Changing vehicles at a station when the feed says nothing: 2 minutes. */
const DEFAULT_CHANGE_MINUTES = 2;

function footpathIndex(
  stopCount: number,
  paths: readonly Footpath[],
  key: (path: Footpath) => number,
  other: (path: Footpath) => number,
): FootpathIndex {
  const start = new Int32Array(stopCount + 1);
  for (const path of paths) {
    start[key(path) + 1]! += 1;
  }
  for (let s = 0; s < stopCount; s++) {
    start[s + 1]! += start[s]!;
  }
  const fill = start.slice(0, stopCount);
  const stop = new Int32Array(paths.length);
  const minutes = new Int32Array(paths.length);
  for (const path of paths) {
    const at = fill[key(path)]!++;
    stop[at] = other(path);
    minutes[at] = path.minutes;
  }
  return { start, stop, minutes };
}

export function buildTimetable(input: TimetableInput): Timetable {
  const sorted = [...input.connections].sort((a, b) => a.departure - b.departure || a.arrival - b.arrival);
  const count = sorted.length;
  const tripCount = sorted.reduce((most, c) => Math.max(most, c.trip + 1), 0);
  const tt: Timetable = {
    stopCount: input.stopCount,
    tripCount,
    from: new Int32Array(count),
    to: new Int32Array(count),
    departure: new Int32Array(count),
    arrival: new Int32Array(count),
    trip: new Int32Array(count),
    tripNotes: new Uint8Array(tripCount),
    board: new Uint8Array(count),
    alight: new Uint8Array(count),
    byArrivalDesc: new Int32Array(count),
    change: new Int32Array(input.stopCount).fill(input.defaultChange ?? DEFAULT_CHANGE_MINUTES),
    walksFrom: footpathIndex(
      input.stopCount,
      input.footpaths ?? [],
      (p) => p.from,
      (p) => p.to,
    ),
    walksTo: footpathIndex(
      input.stopCount,
      input.footpaths ?? [],
      (p) => p.to,
      (p) => p.from,
    ),
  };
  sorted.forEach((c, i) => {
    tt.from[i] = c.from;
    tt.to[i] = c.to;
    tt.departure[i] = c.departure;
    tt.arrival[i] = c.arrival;
    tt.trip[i] = c.trip;
    tt.board[i] = c.board === false ? 0 : 1;
    tt.alight[i] = c.alight === false ? 0 : 1;
    tt.tripNotes[c.trip] = c.notes ?? 0;
  });
  // Ties keep the departure order reversed, so a trip's later connections come first, also
  // when several of them depart and arrive in the same minute.
  const order = Array.from({ length: count }, (_, i) => i).sort(
    (a, b) => tt.arrival[b]! - tt.arrival[a]! || tt.departure[b]! - tt.departure[a]! || b - a,
  );
  tt.byArrivalDesc.set(order);
  for (const [stop, minutes] of input.changeMinutes ?? []) {
    tt.change[stop] = minutes;
  }
  return tt;
}

/**
 * The same timetable with time running backwards: every connection goes from its `to` to its
 * `from`, leaving at minus its arrival and arriving at minus its departure; boarding and
 * getting off swap, and so do the walks' directions. Latest departures in `tt` are earliest
 * arrivals in the result and the other way round, so one scan serves both directions.
 */
export function reverseTimetable(tt: Timetable): Timetable {
  const count = tt.departure.length;
  const reversed: Timetable = {
    stopCount: tt.stopCount,
    tripCount: tt.tripCount,
    from: new Int32Array(count),
    to: new Int32Array(count),
    departure: new Int32Array(count),
    arrival: new Int32Array(count),
    trip: new Int32Array(count),
    tripNotes: tt.tripNotes,
    board: new Uint8Array(count),
    alight: new Uint8Array(count),
    byArrivalDesc: new Int32Array(count),
    change: tt.change,
    walksFrom: tt.walksTo,
    walksTo: tt.walksFrom,
  };
  // `byArrivalDesc` is the reversed timetable's departure order; position[c] is where
  // connection c of `tt` ends up.
  const position = new Int32Array(count);
  tt.byArrivalDesc.forEach((c, i) => {
    position[c] = i;
    reversed.from[i] = tt.to[c]!;
    reversed.to[i] = tt.from[c]!;
    reversed.departure[i] = -tt.arrival[c]!;
    reversed.arrival[i] = -tt.departure[c]!;
    reversed.trip[i] = tt.trip[c]!;
    reversed.board[i] = tt.alight[c]!;
    reversed.alight[i] = tt.board[c]!;
  });
  // The departure order of `tt`, read backwards in time, is the arrival order (latest first).
  for (let c = 0; c < count; c++) {
    reversed.byArrivalDesc[c] = position[c]!;
  }
  return reversed;
}
