import { describe, expect, it } from "vitest";
import { hubLegs, HUBS_PER_STOP } from "./hubs";
import { chain, joinedDay, useful, type HubDay } from "./join";
import { outboundProfile, returnProfile, type Journey, type Profile } from "./profile";
import { buildTimetable, type Connection, type Timetable } from "./timetable";
import { BACK_WINDOW, FROM_HUB_WINDOW, OUT_WINDOW, TO_HUB_WINDOW } from "./windows";

const j = (departure: number, arrival: number): Journey => ({ departure, arrival });

describe("chain", () => {
  const onward = [j(435, 500), j(440, 505), j(500, 560)];

  it("takes the first onward journey the change time allows", () => {
    expect(chain([j(400, 430), j(460, 490)], onward, 5)).toEqual([j(400, 500), j(460, 560)]);
    expect(chain([j(400, 430)], onward, 6)).toEqual([j(400, 505)]);
  });

  it("drops a leg with no onward journey after it", () => {
    expect(chain([j(400, 430), j(480, 510)], onward, 5)).toEqual([j(400, 500)]);
    expect(chain([j(400, 430)], [], 5)).toEqual([]);
  });
});

describe("useful", () => {
  it("keeps the journeys no other one beats by leaving later and arriving no later", () => {
    expect(useful([j(420, 530), j(400, 500), j(405, 520), j(410, 500), j(410, 510)])).toEqual([
      j(410, 500),
      j(420, 530),
    ]);
  });
});

describe("joinedDay", () => {
  const hub = (id: string, change: number, rows: Partial<HubDay>): HubDay => ({
    id,
    name: `Hub ${id}`,
    change,
    out: new Map(),
    back: new Map(),
    toHub: [],
    fromHub: [],
    ...rows,
  });

  it("joins the legs with each hub's journeys and keeps the useful ones of all hubs", () => {
    const day = joinedDay("8500001", "2026-12-17", [
      hub("8509000", 4, {
        toHub: [j(400, 430)],
        out: new Map([["8509999", [j(434, 520)]]]),
        back: new Map([["8509999", [j(900, 960)]]]),
        fromHub: [j(964, 1000), j(1100, 1140)],
      }),
      hub("8509002", 2, {
        toHub: [j(420, 445)],
        out: new Map([["8509999", [j(450, 515)]]]),
        back: new Map([["8509999", [j(1000, 1050)]]]),
        fromHub: [j(1052, 1080)],
      }),
    ]);
    expect(day.date).toBe("2026-12-17");
    // Each joined journey names the hub it changes at.
    const via = (id: string) => ({ via: { id, name: `Hub ${id}` } });
    expect(day.out.get("8509999")).toEqual([{ ...j(420, 515), ...via("8509002") }]);
    expect(day.back.get("8509999")).toEqual([
      { ...j(900, 1000), ...via("8509000") },
      { ...j(1000, 1080), ...via("8509002") },
    ]);
  });

  it("reaches a trailhead at one of the hubs by the leg alone", () => {
    const day = joinedDay("8500001", "2026-12-17", [
      hub("8509000", 4, { toHub: [j(400, 430)], fromHub: [j(964, 1000)] }),
    ]);
    expect(day.out.get("8509000")).toEqual([j(400, 430)]);
    expect(day.back.get("8509000")).toEqual([j(964, 1000)]);
  });

  it("leaves out the home stop and journeys outside the nightly run's windows", () => {
    const day = joinedDay("8500001", "2026-12-17", [
      hub("8509000", 0, {
        toHub: [j(OUT_WINDOW.from - 10, 260), j(300, 320)],
        out: new Map([
          ["8500001", [j(330, 400)]],
          ["8509999", [j(270, 300), j(330, 400)]],
        ]),
        back: new Map([["8509999", [j(1400, 1450)]]]),
        fromHub: [j(1460, BACK_WINDOW.to + 1)],
      }),
    ]);
    expect(day.out.has("8500001")).toBe(false);
    expect(day.out.get("8509999")).toEqual([{ ...j(300, 400), via: { id: "8509000", name: "Hub 8509000" } }]);
    expect(day.back.has("8509999")).toBe(false);
  });
});

/** Deterministic pseudo-random numbers (mulberry32), as in `profile.test.ts`. */
function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * below);
  };
}

const STOPS = 8;

/**
 * Trips over the whole day, without walks: the scan allows one walk between two vehicles,
 * while a join can walk into a hub and out again, which is possible but not in a profile.
 */
function randomTimetable(next: (below: number) => number): Timetable {
  const connections: Connection[] = [];
  for (let trip = 0; trip < 60; trip++) {
    let stop = next(STOPS);
    let time = 4 * 60 + next(20 * 60);
    for (let calls = 1 + next(4); calls > 0; calls--) {
      const to = (stop + 1 + next(STOPS - 1)) % STOPS;
      const arrival = time + 5 + next(40);
      connections.push({ from: stop, to, departure: time, arrival, trip, board: next(7) > 0, alight: next(7) > 0 });
      stop = to;
      time = arrival + next(3);
    }
  }
  const changeMinutes = new Map(Array.from({ length: STOPS }, (_, stop) => [stop, next(6)] as const));
  return buildTimetable({ stopCount: STOPS, connections, footpaths: [], changeMinutes });
}

const row = (profile: Profile) => new Map([...profile].map(([stop, journeys]) => [String(stop), journeys]));

describe("joinedDay on random timetables", () => {
  it("never gives a journey faster than the home stop's own profile, and often the same", () => {
    const stops = Array.from({ length: STOPS }, (_, stop) => stop);
    let joined = 0;
    let exact = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const next = random(seed);
      const tt = randomTimetable(next);
      const hubs = [0, 1, 2].map((index) => ({ index, id: String(index), name: "", change: tt.change[index] ?? 0 }));
      const homes = stops.filter((stop) => stop > 2);
      const legs = hubLegs(tt, hubs, homes, { toHub: TO_HUB_WINDOW, fromHub: FROM_HUB_WINDOW }, HUBS_PER_STOP);
      for (const home of homes) {
        const day = joinedDay(
          String(home),
          "2026-12-17",
          legs.map((hub) => ({
            ...hub,
            out: row(outboundProfile(tt, hub.index, OUT_WINDOW, stops)),
            back: row(returnProfile(tt, hub.index, BACK_WINDOW, stops)),
            toHub: hub.toHub.get(home) ?? [],
            fromHub: hub.fromHub.get(home) ?? [],
          })),
        );
        const own = {
          out: row(outboundProfile(tt, home, OUT_WINDOW, stops)),
          back: row(returnProfile(tt, home, BACK_WINDOW, stops)),
        };
        for (const direction of ["out", "back"] as const) {
          for (const [stop, journeys] of day[direction]) {
            const best = own[direction].get(stop) ?? [];
            for (const journey of journeys) {
              // The fastest real way leaves no earlier and arrives no later.
              const match = best.find((b) => b.departure >= journey.departure && b.arrival <= journey.arrival);
              expect(match, `seed ${seed}, home ${home}, ${direction} ${stop}`).toBeDefined();
              joined++;
              exact += match?.departure === journey.departure && match.arrival === journey.arrival ? 1 : 0;
            }
          }
        }
      }
    }
    // Not vacuous: many joined journeys, and many as fast as the real ones.
    expect(joined).toBeGreaterThan(1000);
    expect(exact / joined).toBeGreaterThan(0.5);
  });
});
