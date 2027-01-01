/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds in hot loops; `?? 0` would only hide bugs. */
/**
 * All useful connections of one day between an origin and every stop, in both directions.
 * A connection is kept only if no other one leaves later and arrives no later (Pareto
 * optimal): a 04:30 that arrives at the same time as the 05:40 is dropped.
 *
 * One profile scan per direction (Dibbelt, Pajor, Strasser, Wagner): a single pass over the
 * connections, latest first. It gives the same journeys as one scan of `scan.ts` per moment
 * someone can leave or arrive (the tests compare them), in a fraction of the time.
 */
import { BIKE_NOTE_BITS } from "./bike";
import type { TravelStop } from "./stop";
import { reverseTimetable, type Timetable } from "./timetable";

/** One way between two stops: leaves at `departure`, arrives at `arrival` (minutes). */
export interface Journey {
  departure: number;
  arrival: number;
  /** With a bike, the notes of all its trips (`BIKE_NOTE`); missing when there are none. */
  notes?: number;
  /** For a journey joined at a hub (`join.ts`): the hub it changes at. */
  via?: TravelStop;
}

export interface Window {
  /** First minute considered, inclusive. */
  from: number;
  /** Last minute considered, inclusive. */
  to: number;
}

/** Journeys per stop index, sorted by departure. Stops with none are left out. */
export type Profile = Map<number, Journey[]>;

const NEVER = 2 ** 30;

/**
 * The scan carries a time and the notes on the way as one number, the time in the high bits: the
 * smaller number arrives earlier or, at the same time, has the lighter notes. So the notes never
 * change a journey's times. Shifting back also works for the negative times of a reversed timetable.
 */
const withNotes = (time: number, notes = 0) => time * (1 << BIKE_NOTE_BITS) + notes;
const timeOf = (value: number) => value >> BIKE_NOTE_BITS;
const notesOf = (value: number) => value & ((1 << BIKE_NOTE_BITS) - 1);

/** Walking minutes to `origin` per stop a walk away (the shortest walk where there are several). */
function walksInto(tt: Timetable, origin: number): Map<number, number> {
  const walks = new Map<number, number>();
  for (let w = tt.walksTo.start[origin]!; w < tt.walksTo.start[origin + 1]!; w++) {
    const stop = tt.walksTo.stop[w]!;
    walks.set(stop, Math.min(walks.get(stop) ?? NEVER, tt.walksTo.minutes[w]!));
  }
  return walks;
}

/** Every moment someone can arrive at the origin within the window, ascending. */
function arrivalTimes(tt: Timetable, origin: number, window: Window): number[] {
  const near = walksInto(tt, origin).set(origin, 0);
  const times = new Set<number>();
  for (let c = 0; c < tt.arrival.length; c++) {
    const walk = near.get(tt.to[c]!);
    const time = tt.arrival[c]! + (walk ?? 0);
    if (walk !== undefined && tt.alight[c] === 1 && time >= window.from && time <= window.to) {
      times.add(time);
    }
  }
  return [...times].sort((a, b) => a - b);
}

/**
 * Per stop, when you can be ready to board there and the earliest arrival at the origin from
 * then on, with its notes (`withNotes`): pairs pushed latest first, so both `ready` and `home`
 * decrease along each list.
 */
interface StopProfiles {
  ready: (number[] | undefined)[];
  home: (number[] | undefined)[];
}

/** Earliest arrival at the origin, with its notes, when ready to board at `stop` at `time`, or NEVER. */
function homeFrom(profiles: StopProfiles, stop: number, time: number): number {
  const ready = profiles.ready[stop];
  if (!ready || ready[0]! < time) {
    return NEVER;
  }
  // The last entry still ready at `time` is the one leaving soonest after it, and the best.
  let lo = 0;
  let hi = ready.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ready[mid]! >= time) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return profiles.home[stop]![lo]!;
}

/**
 * The profile scan towards `origin`, arriving by `latest`. Changing vehicles at a stop takes
 * its change time; staying on the same trip doesn't; a walk is taken at most once between two
 * vehicles and includes the change, as in `scan.ts`.
 */
function scanTowards(tt: Timetable, origin: number, latest: number): StopProfiles {
  const profiles: StopProfiles = { ready: new Array(tt.stopCount), home: new Array(tt.stopCount) };
  /** Per trip, the earliest arrival at the origin when staying on board, with the notes from there. */
  const onBoard = new Int32Array(tt.tripCount).fill(NEVER);
  const { walksFrom } = tt;

  for (let c = tt.departure.length - 1; c >= 0; c--) {
    if (tt.departure[c]! > latest) {
      continue;
    }
    const trip = tt.trip[c]!;
    const stay = onBoard[trip]!;
    let home = NEVER;
    if (tt.alight[c] === 1) {
      // Getting off at `to`: home already, or change there, or walk to a stop nearby.
      const to = tt.to[c]!;
      const arrival = tt.arrival[c]!;
      if (to === origin) {
        home = withNotes(arrival);
      } else {
        home = homeFrom(profiles, to, arrival + tt.change[to]!);
        for (let w = walksFrom.start[to]!; w < walksFrom.start[to + 1]!; w++) {
          const stop = walksFrom.stop[w]!;
          const at = arrival + walksFrom.minutes[w]!;
          home = Math.min(home, stop === origin ? withNotes(at) : homeFrom(profiles, stop, at));
        }
      }
    }
    // NEVER has no notes in its low bits, so it stays at least NEVER.
    home = Math.min(stay, home | tt.tripNotes[trip]!);
    onBoard[trip] = home;
    if (tt.board[c] === 1 && home < NEVER) {
      const from = tt.from[c]!;
      const ready = (profiles.ready[from] ??= []);
      const homes = (profiles.home[from] ??= []);
      const last = ready.length - 1;
      if (last < 0 || home < homes[last]!) {
        if (ready[last] === tt.departure[c]) {
          homes[last] = home;
        } else {
          ready.push(tt.departure[c]!);
          homes.push(home);
        }
      }
    }
  }
  return profiles;
}

/** Arriving at the origin within the window: when you have to leave each wanted stop. */
export function returnProfile(tt: Timetable, origin: number, window: Window, stops: readonly number[]): Profile {
  const profile: Profile = new Map();
  const times = arrivalTimes(tt, origin, window);
  if (times.length === 0) {
    return profile;
  }
  const profiles = scanTowards(tt, origin, times.at(-1)!);
  const walksHome = walksInto(tt, origin);
  const { walksFrom } = tt;

  for (const stop of stops) {
    if (stop === origin) {
      continue;
    }
    // Ways to set off from the stop: board there, or walk to a stop nearby and board there.
    const ways: { leave: number; home: number; notes: number }[] = [];
    const addFrom = (boardAt: number, walk: number) => {
      const ready = profiles.ready[boardAt] ?? [];
      const homes = profiles.home[boardAt] ?? [];
      ready.forEach((time, i) => ways.push({ leave: time - walk, home: timeOf(homes[i]!), notes: notesOf(homes[i]!) }));
    };
    addFrom(stop, 0);
    for (let w = walksFrom.start[stop]!; w < walksFrom.start[stop + 1]!; w++) {
      if (walksFrom.stop[w] !== origin) {
        addFrom(walksFrom.stop[w]!, walksFrom.minutes[w]!);
      }
    }
    ways.sort((a, b) => a.home - b.home || a.notes - b.notes);
    const walkHome = walksHome.get(stop);

    // For each arrival home, the latest way to leave that makes it.
    const journeys: Journey[] = [];
    let next = 0;
    let latest = -NEVER;
    let notes = 0;
    for (const arrival of times) {
      for (; next < ways.length && ways[next]!.home <= arrival; next++) {
        const way = ways[next]!;
        if (way.leave > latest) {
          latest = way.leave;
          notes = way.notes;
        }
      }
      const walks = walkHome !== undefined && arrival - walkHome >= latest;
      const departure = walks ? arrival - walkHome : latest;
      // An earlier arrival with the same departure wins.
      if (departure !== -NEVER && journeys.at(-1)?.departure !== departure) {
        journeys.push(walks || notes === 0 ? { departure, arrival } : { departure, arrival, notes });
      }
    }
    if (journeys.length > 0) {
      profile.set(stop, journeys);
    }
  }
  return profile;
}

/** The pipeline asks for both directions of each day's timetable: reverse it once. */
const reversedTimetables = new WeakMap<Timetable, Timetable>();

/** Leaving the origin within the window: when you arrive at each wanted stop. */
export function outboundProfile(tt: Timetable, origin: number, window: Window, stops: readonly number[]): Profile {
  let reversed = reversedTimetables.get(tt);
  if (!reversed) {
    reversed = reverseTimetable(tt);
    reversedTimetables.set(tt, reversed);
  }
  // Leaving at t is arriving at -t with time reversed.
  const back = returnProfile(reversed, origin, { from: -window.to, to: -window.from }, stops);
  const profile: Profile = new Map();
  for (const [stop, journeys] of back) {
    profile.set(
      stop,
      journeys.map((journey) => ({ ...journey, departure: -journey.arrival, arrival: -journey.departure })).reverse(),
    );
  }
  return profile;
}
