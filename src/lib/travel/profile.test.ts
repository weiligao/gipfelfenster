/* eslint-disable @typescript-eslint/no-non-null-assertion -- typed arrays indexed within their bounds. */
import { describe, expect, it } from "vitest";
import { outboundProfile, returnProfile, type Profile, type Window } from "./profile";
import { UNREACHABLE, earliestArrivals, latestDepartures } from "./scan";
import { buildTimetable, type Connection, type Timetable } from "./timetable";

const HOME = 0;
const HUB = 1;
const TRAILHEAD = 2;
const NEAR_HOME = 3; // a 5-minute walk from HOME

const t = (clock: string): number => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
};

const leg = (trip: number, from: number, departure: string, to: number, arrival: string): Connection => ({
  from,
  to,
  departure: t(departure),
  arrival: t(arrival),
  trip,
});

const timetable = buildTimetable({
  stopCount: 4,
  connections: [
    // 04:30 reaches the hub early and waits for the 07:00 bus, like the 05:40 does.
    leg(0, HOME, "04:30", HUB, "05:00"),
    leg(1, HOME, "05:40", HUB, "06:10"),
    leg(2, HUB, "07:00", TRAILHEAD, "08:05"),
    // 06:30 from a stop near home reaches the hub in time for a later, direct bus.
    leg(3, NEAR_HOME, "06:30", HUB, "07:05"),
    leg(4, HUB, "07:10", TRAILHEAD, "08:10"),
    // Home again: two buses from the trailhead, one train from the hub.
    leg(5, TRAILHEAD, "14:00", HUB, "15:00"),
    leg(6, TRAILHEAD, "15:00", HUB, "16:05"),
    leg(7, HUB, "16:00", HOME, "16:30"),
    leg(8, HUB, "17:00", HOME, "17:30"),
  ],
  footpaths: [
    { from: HOME, to: NEAR_HOME, minutes: 5 },
    { from: NEAR_HOME, to: HOME, minutes: 5 },
  ],
});

describe("outboundProfile", () => {
  const profile = outboundProfile(timetable, HOME, { from: t("04:00"), to: t("12:00") }, [TRAILHEAD, HUB, HOME]);

  it("drops a departure that arrives no earlier than a later one", () => {
    // 04:30 and 05:40 both arrive at 08:05: only 05:40 is kept. Leaving at 06:25 to walk
    // to the stop near home arrives at 08:10.
    expect(profile.get(TRAILHEAD)).toEqual([
      { departure: t("05:40"), arrival: t("08:05") },
      { departure: t("06:25"), arrival: t("08:10") },
    ]);
  });

  it("leaves the origin itself out", () => {
    expect(profile.has(HOME)).toBe(false);
  });
});

describe("returnProfile", () => {
  const profile = returnProfile(timetable, HOME, { from: t("10:00"), to: t("23:59") }, [TRAILHEAD]);

  it("lists the latest departure from the stop for each arrival home", () => {
    expect(profile.get(TRAILHEAD)).toEqual([
      { departure: t("14:00"), arrival: t("16:30") },
      { departure: t("15:00"), arrival: t("17:30") },
    ]);
  });
});

/** The profile as one scan per moment of leaving or arriving gives it: the reference. */
function referenceProfile(tt: Timetable, origin: number, window: Window, direction: "out" | "back"): Profile {
  const walks = direction === "out" ? tt.walksFrom : tt.walksTo;
  const near = new Map<number, number>([[origin, 0]]);
  for (let w = walks.start[origin]!; w < walks.start[origin + 1]!; w++) {
    near.set(walks.stop[w]!, Math.min(near.get(walks.stop[w]!) ?? UNREACHABLE, walks.minutes[w]!));
  }
  const times = new Set<number>();
  for (let c = 0; c < tt.departure.length; c++) {
    const walk = near.get(direction === "out" ? tt.from[c]! : tt.to[c]!);
    const allowed = direction === "out" ? tt.board[c] : tt.alight[c];
    const time = direction === "out" ? tt.departure[c]! - (walk ?? 0) : tt.arrival[c]! + (walk ?? 0);
    if (walk !== undefined && allowed === 1 && time >= window.from && time <= window.to) {
      times.add(time);
    }
  }
  const profile: Profile = new Map();
  for (const time of [...times].sort((a, b) => a - b)) {
    const reached =
      direction === "out"
        ? earliestArrivals(tt, [{ stop: origin, time }])
        : latestDepartures(tt, [{ stop: origin, time }]);
    for (let stop = 0; stop < tt.stopCount; stop++) {
      const at = reached[stop]!;
      if (stop === origin || Math.abs(at) === UNREACHABLE) {
        continue;
      }
      const journeys = profile.get(stop) ?? [];
      if (direction === "out") {
        if (journeys.at(-1)?.arrival === at) {
          journeys.pop();
        }
        journeys.push({ departure: time, arrival: at });
      } else if (journeys.at(-1)?.departure !== at) {
        journeys.push({ departure: at, arrival: time });
      }
      profile.set(stop, journeys);
    }
  }
  return profile;
}

/** Deterministic pseudo-random numbers (mulberry32). */
function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

/**
 * A small, dense timetable: trips that overlap in time, connections within one minute, stops
 * where you may not board or get off, walks, and change times of 0 to 3 minutes.
 */
function randomTimetable(next: (below: number) => number): Timetable {
  const stopCount = 6;
  const connections: Connection[] = [];
  for (let trip = 0; trip < 12; trip++) {
    let stop = next(stopCount);
    let time = 300 + next(60);
    for (let calls = 1 + next(4); calls > 0; calls--) {
      const to = (stop + 1 + next(stopCount - 1)) % stopCount;
      const arrival = time + next(4);
      connections.push({ from: stop, to, departure: time, arrival, trip, board: next(7) > 0, alight: next(7) > 0 });
      stop = to;
      time = arrival + next(2);
    }
  }
  const footpaths = Array.from({ length: next(4) }, () => {
    const from = next(stopCount);
    return { from, to: (from + 1 + next(stopCount - 1)) % stopCount, minutes: 1 + next(4) };
  });
  const changeMinutes = new Map(Array.from({ length: stopCount }, (_, stop) => [stop, next(4)] as const));
  return buildTimetable({ stopCount, connections, footpaths, changeMinutes });
}

describe("the profile scan", () => {
  it("gives the same journeys as one scan per moment of leaving or arriving", () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const next = random(seed);
      const tt = randomTimetable(next);
      const origin = next(tt.stopCount);
      const stops = Array.from({ length: tt.stopCount }, (_, stop) => stop);
      const window = { from: 290 + next(40), to: 340 + next(60) };
      const sorted = (profile: Profile) => [...profile].sort(([a], [b]) => a - b);
      expect(sorted(outboundProfile(tt, origin, window, stops)), `out, seed ${seed}`).toEqual(
        sorted(referenceProfile(tt, origin, window, "out")),
      );
      expect(sorted(returnProfile(tt, origin, window, stops)), `back, seed ${seed}`).toEqual(
        sorted(referenceProfile(tt, origin, window, "back")),
      );
    }
  });

  it("carries the notes of the trips taken, without changing any time", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const next = random(seed);
      const plain = randomTimetable(next);
      const origin = next(plain.stopCount);
      const stops = Array.from({ length: plain.stopCount }, (_, stop) => stop);
      const window = { from: 290, to: 400 };
      const tripNotes = Uint8Array.from({ length: plain.tripCount }, () => next(8));
      const profiles = (tt: Timetable) => [
        outboundProfile(tt, origin, window, stops),
        returnProfile(tt, origin, window, stops),
      ];
      const times = (profile?: Profile) =>
        [...(profile ?? [])].map(([stop, journeys]) => [stop, journeys.map((j) => [j.departure, j.arrival])]);
      const without = profiles(plain);
      profiles({ ...plain, tripNotes }).forEach((profile, direction) => {
        expect(times(profile), `seed ${seed}`).toEqual(times(without[direction]));
        for (const [stop, journeys] of profile) {
          const walks = direction === 0 ? plain.walksTo : plain.walksFrom;
          const walkMinutes = Array.from(walks.stop.keys())
            .filter((w) => w >= walks.start[stop]! && w < walks.start[stop + 1]! && walks.stop[w] === origin)
            .map((w) => walks.minutes[w]);
          for (const { departure, arrival, notes = 0 } of journeys) {
            // A walk all the way is listed at the moments a vehicle arrives, also one not allowed below.
            if (notes === 0 && walkMinutes.includes(arrival - departure)) {
              continue;
            }
            // The journey must exist on the trips that have no other notes than its own.
            const allowed = (c: number) => (tripNotes[plain.trip[c]!]! & ~notes) === 0;
            const some = {
              ...plain,
              board: plain.board.map((board, c) => (allowed(c) ? board : 0)),
              alight: plain.alight.map((alight, c) => (allowed(c) ? alight : 0)),
            };
            const found = profiles(some)[direction]?.get(stop) ?? [];
            expect(found, `seed ${seed}, stop ${stop}`).toContainEqual({ departure, arrival });
          }
        }
      });
    }
  });
});
