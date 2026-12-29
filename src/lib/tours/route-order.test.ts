import { describe, expect, it } from "vitest";
import { isBackwards, orderAlongLine, orderByDistance } from "./route-order";

/** About 111 m per 0.001° of latitude; the line runs north from (8, 46). */
const at = (north: number, east = 0) => ({ lon: 8 + east / 1000, lat: 46 + north / 1000 });
const line = (...norths: number[]) => norths.map((north) => at(north));
const place = (externalId: string, north: number, access = false, east = 0, elevationM: number | null = null) => ({
  externalId,
  position: at(north, east),
  elevationM,
  access,
});

describe("orderAlongLine", () => {
  it("orders a traverse from one access point over the summit to the other", () => {
    const places = [place("summit", 10), place("end", 20, true), place("start", 0, true)];
    expect(orderAlongLine(places, line(0, 5, 10, 15, 20))).toEqual(["start", "summit", "end"]);
  });

  it("counts a waypoint of an out-and-back line on the way up", () => {
    const places = [place("summit", 20), place("hut", 10), place("start", 0, true)];
    expect(orderAlongLine(places, line(0, 10, 20, 10, 0))).toEqual(["start", "hut", "summit"]);
  });

  it("reads a line drawn from the far end backwards", () => {
    const places = [place("start", 0, true), place("summit", 20)];
    expect(orderAlongLine(places, line(20, 10, 0))).toEqual(["start", "summit"]);
  });

  it("matches a hut a little off the line, and an access point where the line starts at the stop", () => {
    // 0.002° east is about 155 m; 0.012° about 930 m.
    const places = [place("hut", 10, false, 2), place("start", 0, true, 12), place("summit", 20)];
    expect(orderAlongLine(places, line(0, 10, 20))).toEqual(["start", "hut", "summit"]);
  });

  it("is null when a summit lies off the line, without a line, or with a single place", () => {
    expect(orderAlongLine([place("start", 0, true), place("summit", 20, false, 8)], line(0, 20))).toBeNull();
    expect(orderAlongLine([place("start", 0, true), place("summit", 20)], [at(0)])).toBeNull();
    expect(orderAlongLine([place("start", 0, true)], line(0, 20))).toBeNull();
  });
});

describe("isBackwards", () => {
  // Bordierhütte (2886 m) down to Gasenried (1659 m).
  const places = [place("village", 0, true, 0, 1659), place("hut", 20, true, 0, 2886)];
  const down = { ascentM: 910, descentM: 2100 };

  it("tells from the stated ascent and descent which way a traverse goes", () => {
    expect(isBackwards(["village", "hut"], places, down)).toBe(true);
    expect(isBackwards(["hut", "village"], places, down)).toBe(false);
  });

  it("is null when the values fit neither way, or both, or one is missing", () => {
    expect(isBackwards(["village", "hut"], places, { ascentM: 500, descentM: 1000 })).toBeNull();
    expect(isBackwards(["village", "hut"], places, { ascentM: 910, descentM: null })).toBeNull();
    const level = [place("a", 0, true, 0, 1000), place("b", 20, true, 0, 1060)];
    expect(isBackwards(["a", "b"], level, { ascentM: 500, descentM: 560 })).toBeNull();
  });
});

describe("orderByDistance", () => {
  const UNKNOWN = { ascentM: null, descentM: null, starts: [], finishes: [], namedEnds: [], chains: [] };
  // A traverse north over a summit, with a hut on each side of it.
  const start = place("start", 0, true, 0, 900);
  const hutA = place("hutA", 10, false, 1, 1900);
  const summit = place("summit", 20, false, 0, 2400);
  const hutB = place("hutB", 30, false, -1, 2100);
  const end = place("end", 40, true, 0, 1000);

  it("takes a traverse's huts on the side of the summit they lie on, not by elevation", () => {
    // Which end is the start isn't known without a line: the first access point listed.
    expect(orderByDistance([summit, start, hutB, end, hutA], "traverse", UNKNOWN)).toEqual([
      "start",
      "hutA",
      "summit",
      "hutB",
      "end",
    ]);
  });

  it("finds a traverse's ends among more than two access points, whatever their order", () => {
    const village = place("village", 32, true, 0, 1200);
    const inOrder = ["start", "hutA", "summit", "village", "end"];
    expect(orderByDistance([village, start, hutA, end, summit], "traverse", UNKNOWN)).toEqual(inOrder);
    expect(orderByDistance([village, end, hutA, start, summit], "traverse", UNKNOWN)).toEqual(inOrder.toReversed());
  });

  it("goes between the access points that fit the stated ascent and descent, not the shortest way", () => {
    // Breithorn: from the cable car over the summit down to Zermatt. Cervinia on the other side is a shorter way, and
    // 400 m higher: near enough to fit, but not as well.
    const lift = place("lift", 20, true, 0, 3800);
    const top = place("top", 22, false, 0, 4160);
    const cervinia = place("cervinia", 0, true, 0, 2000);
    const zermatt = place("zermatt", 40, true, 0, 1600);
    const places = [cervinia, top, zermatt, lift];
    const endsOf = (climb: { ascentM: number | null; descentM: number | null }, ...namedEnds: string[]) => {
      const order = orderByDistance(places, "traverse", { ...UNKNOWN, ...climb, namedEnds });
      return [order?.[0], order?.at(-1)].sort();
    };
    expect(endsOf({ ascentM: 350, descentM: 2560 })).toEqual(["lift", "zermatt"]);
    expect(endsOf(UNKNOWN)).toEqual(["cervinia", "zermatt"]);
    // An end the title names comes first.
    expect(endsOf({ ascentM: 350, descentM: 2560 }, "cervinia")).toEqual(["cervinia", "lift"]);
    // Fits no pair.
    expect(endsOf({ ascentM: 5000, descentM: 0 })).toEqual(["cervinia", "zermatt"]);
  });

  it("goes from a start and to an end the title says, and fits the climb only that way round", () => {
    const [low, middle, high] = [
      place("at900", 0, true, 0, 900),
      place("at1400", 10, true, 0, 1400),
      place("at1900", 20, true, 0, 1900),
    ];
    const endsOf = (hints: object) => {
      const order = orderByDistance([low, middle, high], "traverse", { ...UNKNOWN, ...hints });
      return [order?.[0], order?.at(-1)];
    };
    expect(endsOf({ starts: ["at1900"], finishes: ["at1400"] })).toEqual(["at1900", "at1400"]);
    // 500 m down to the middle one: from the high one, not from the low one.
    expect(endsOf({ finishes: ["at1400"], ascentM: 500, descentM: 1000 })).toEqual(["at1900", "at1400"]);
  });

  it("follows the places a title strings together, also where that is longer", () => {
    const follow = (...chain: string[]) =>
      orderByDistance([summit, start, hutB, end, hutA], "traverse", { ...UNKNOWN, chains: [chain] });
    expect(follow("hutB", "summit", "end")).toEqual(["start", "hutA", "hutB", "summit", "end"]);
    // The other way round, or places it can't follow.
    expect(follow("summit", "hutA")).toEqual(["start", "hutA", "summit", "hutB", "end"]);
    expect(follow("summit", "end", "start")).toEqual(["start", "hutA", "summit", "hutB", "end"]);
  });

  it("keeps the ends of a traverse with two access points, also when a summit lies beyond one", () => {
    const beyond = place("beyond", 50, false, 0, 2000);
    expect(orderByDistance([start, end, beyond], "traverse", UNKNOWN)).toEqual(["start", "beyond", "end"]);
  });

  it("goes up an out-and-back route: the hut before the summit, not on the way down", () => {
    expect(orderByDistance([summit, start, hutA], "round-trip", UNKNOWN)).toEqual(["start", "hutA", "summit"]);
  });

  it("takes the summit before a fore-summit a few meters away, climbing the least the wrong way", () => {
    // 22 m apart: either order is about as long, so elevation decides.
    const foreSummit = place("fore", 19.8, false, 0, 2350);
    expect(orderByDistance([summit, foreSummit, start], "round-trip", UNKNOWN)).toEqual(["start", "fore", "summit"]);
  });

  it("puts a round trip's other access points right after the first", () => {
    const parking = place("parking", 1, true, 0, 950);
    expect(orderByDistance([summit, parking, start, hutA], "round-trip", UNKNOWN)).toEqual([
      "parking",
      "start",
      "hutA",
      "summit",
    ]);
  });

  it("goes nearest first when there are too many waypoints to try every order", () => {
    const many = Array.from({ length: 9 }, (_, i) => place(`p${i}`, 39 - i * 4, false, 0, 1000 + i));
    expect(orderByDistance([start, ...many], "round-trip", UNKNOWN)).toEqual([
      "start",
      ...many.map((p) => p.externalId).reverse(),
    ]);
  });

  it("is null without an access point or with a single place", () => {
    expect(orderByDistance([summit, hutA], "round-trip", UNKNOWN)).toBeNull();
    expect(orderByDistance([start], "round-trip", UNKNOWN)).toBeNull();
  });
});
