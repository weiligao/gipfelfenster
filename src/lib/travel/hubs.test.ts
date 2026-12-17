import { describe, expect, it } from "vitest";
import { HUBS, hubLegs } from "./hubs";
import { ORIGINS } from "./origins";
import { buildTimetable, type Connection } from "./timetable";

// Three hubs and three other stops. A reaches hub 0 in 20 minutes, hub 1 in 30, hub 2 in 60;
// B reaches hub 1 and hub 2 in 30 minutes each; C reaches nothing by noon.
const [H0, H1, H2, A, B, C] = [0, 1, 2, 3, 4, 5];
const MORNING = { from: 4 * 60, to: 12 * 60 };
const EVENING = { from: 14 * 60, to: 25 * 60 };

let trip = 0;
const ride = (from: number, departure: number, to: number, minutes: number): Connection => ({
  from,
  to,
  departure,
  arrival: departure + minutes,
  trip: trip++,
});

const tt = buildTimetable({
  stopCount: 6,
  connections: [
    ride(A, 420, H0, 20),
    ride(A, 420, H1, 30),
    ride(A, 420, H2, 60),
    ride(B, 480, H1, 30),
    ride(B, 480, H2, 30),
    // C's only train arrives after noon.
    ride(C, 700, H0, 30),
    // Home in the evening from hub 0.
    ride(H0, 1080, A, 20),
    // Hub 2 to hub 0: a hub belongs to no catchment, even when it reaches others.
    ride(H2, 420, H0, 10),
  ],
});

/** Per hub, the stops of its catchment, ascending. */
const catchments = (hubs: number[], stops: number[], count: number) =>
  hubLegs(
    tt,
    hubs.map((index) => ({ index })),
    stops,
    { toHub: MORNING, fromHub: EVENING },
    count,
  ).map((legs) => [...legs.toHub.keys()]);

describe("catchments", () => {
  it("gives each stop its fastest hubs", () => {
    expect(catchments([H0, H1, H2], [A, B, C], 2)).toEqual([[A], [A, B], [B]]);
  });

  it("gives a tie to the hub listed first", () => {
    // B reaches hub 1 and hub 2 in 30 minutes each.
    expect(catchments([H0, H1, H2], [A, B, C], 1)).toEqual([[A], [B], []]);
    expect(catchments([H0, H2, H1], [A, B, C], 1)).toEqual([[A], [B], []]);
  });

  it("keeps every hub a stop reaches when it reaches fewer than asked for", () => {
    expect(catchments([H0, H1, H2], [A, B, C], 5)).toEqual([[A], [A, B], [A, B]]);
  });

  it("leaves out the hubs themselves and stops that reach no hub in the window", () => {
    const all = catchments([H0, H1, H2], [H0, H1, H2, A, B, C], 3).flat();
    expect(all).not.toContain(C);
    expect(all.filter((stop) => stop <= H2)).toEqual([]);
  });
});

describe("hubLegs", () => {
  it("stores each hub's legs to and from the stops of its catchment only", () => {
    const [h0, h1] = hubLegs(tt, [{ index: H0 }, { index: H1 }], [A, B, C], { toHub: MORNING, fromHub: EVENING }, 1);
    expect(h0?.index).toBe(H0);
    expect(h0?.toHub).toEqual(new Map([[A, [{ departure: 420, arrival: 440 }]]]));
    expect(h0?.fromHub).toEqual(new Map([[A, [{ departure: 1080, arrival: 1100 }]]]));
    // B's fastest hub is hub 1; A's is hub 0, so hub 1 holds no leg for A.
    expect([...(h1?.toHub.keys() ?? [])]).toEqual([B]);
    expect(h1?.fromHub.size).toBe(0);
  });
});

describe("HUBS", () => {
  it("lists each stop once, with a Swiss stop number", () => {
    const ids = HUBS.map((hub) => hub.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^85\d{5}$/.test(id))).toBe(true);
  });

  it("includes the public site's origins, so their rows are computed", () => {
    expect(HUBS.map((hub) => hub.id)).toEqual(expect.arrayContaining(ORIGINS.map((origin) => origin.id)));
  });
});
