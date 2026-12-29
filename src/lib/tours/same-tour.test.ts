import { describe, expect, it } from "vitest";
import type { LinePoint } from "./line";
import { relatedTours, type ComparableLeg } from "./same-tour";

/** A place `x` km east and `y` km north of a point near Andermatt. */
const at = (x: number, y = 0): LinePoint => ({
  lon: 8.6 + x / (111.2 * Math.cos((46.6 * Math.PI) / 180)),
  lat: 46.6 + y / 111.2,
  elevationM: null,
});

const leg = (id: number, line: LinePoint[], rest: Partial<ComparableLeg> = {}): ComparableLeg => ({
  id,
  source: "wanderland",
  externalId: String(id),
  routeType: "traverse",
  oneWay: false,
  line,
  summit: null,
  ...rest,
});
const pairs = (...legs: ComparableLeg[]) => [...relatedTours("hiking", legs).same];

const LOOP = [at(0), at(3), at(3, 3), at(0, 3), at(0)];
const LOOP_FROM_ELSEWHERE = [at(3, 3), at(3), at(0), at(0, 3), at(3, 3)];

describe("the same tour", () => {
  it("lists the official source's tour, and within a source the lowest route number", () => {
    const line = [at(0), at(10)];
    expect(pairs(leg(1, line, { source: "camptocamp" }), leg(2, line))).toEqual([[1, 2]]);
    expect(pairs(leg(1, line, { externalId: "61-0" }), leg(2, line, { externalId: "7-11" }))).toEqual([[1, 2]]);
  });

  it("matches lines up to 50 m apart, not farther", () => {
    expect(pairs(leg(1, [at(0), at(10)]), leg(2, [at(0, 0.04), at(10, 0.04)]))).toEqual([[2, 1]]);
    expect(pairs(leg(1, [at(0), at(10)]), leg(2, [at(0, 0.07), at(10, 0.07)]))).toEqual([]);
  });

  it("needs 80 % of both lines", () => {
    const detour = (km: number) => [at(0), at(km), at(km, 0.5), at(10, 0.5), at(10)];
    // The detour leaves the straight path for its last part and ends at the same place.
    expect(pairs(leg(1, [at(0), at(10)]), leg(2, detour(9)))).toEqual([[2, 1]]);
    expect(pairs(leg(1, [at(0), at(10)]), leg(2, detour(7.2)))).toEqual([]);
    // All of the short one runs along the long one, but not the other way round.
    expect(pairs(leg(1, [at(0), at(5)]), leg(2, [at(0), at(5), at(5, 1.4), at(5)]))).toEqual([]);
  });

  it("lets a traverse's ends be 1.5 km apart, either way round", () => {
    expect(pairs(leg(1, [at(0), at(20)]), leg(2, [at(18.7), at(1.3)]))).toEqual([[2, 1]]);
    expect(pairs(leg(1, [at(0), at(20)]), leg(2, [at(0), at(18.3)]))).toEqual([]);
  });

  it("matches a loop started elsewhere, but not a loop with a traverse", () => {
    const loop = { routeType: "round-trip" } as const;
    expect(pairs(leg(1, LOOP, loop), leg(2, LOOP_FROM_ELSEWHERE, loop))).toEqual([[2, 1]]);
    expect(pairs(leg(1, LOOP, loop), leg(2, LOOP))).toEqual([]);
  });

  it("never hides a direction the listed tour can't be done in", () => {
    const [there, back] = [
      [at(0), at(10)],
      [at(10), at(0)],
    ] as const;
    const oneWay = { oneWay: true };
    expect(pairs(leg(1, [...there], oneWay), leg(2, [...back], oneWay))).toEqual([]);
    expect(pairs(leg(1, [...there], oneWay), leg(2, [...there]))).toEqual([]);
    expect(pairs(leg(1, [...there], oneWay), leg(2, [...there], oneWay))).toEqual([[2, 1]]);
    expect(pairs(leg(1, [...there]), leg(2, [...back], oneWay))).toEqual([[2, 1]]);
  });

  it("matches Camptocamp's traverse with a one-way one: Camptocamp doesn't say which way it goes", () => {
    const camptocamp = leg(2, [at(10), at(0)], { source: "camptocamp" });
    expect(pairs(leg(1, [at(0), at(10)], { oneWay: true }), camptocamp)).toEqual([[2, 1]]);
  });

  it("keeps two of Camptocamp's routes apart: each has its own reports", () => {
    const line = [at(0), at(10)];
    const source = { source: "camptocamp" } as const;
    expect(pairs(leg(1, line, source), leg(2, line, source), leg(3, line, { externalId: "x" }))).toEqual([
      [1, 3],
      [2, 3],
    ]);
  });

  it("doesn't join two tours through a third", () => {
    // 2 is like 1, and 3 is like 2, but 3 shares too little with 1, the one listed.
    const shifted = (from: number) => [at(from), at(from + 10)];
    expect(pairs(leg(1, shifted(0)), leg(2, shifted(1.2)), leg(3, shifted(2.4)))).toEqual([[2, 1]]);
  });
});

describe("the same tour for ski and snowshoe tours", () => {
  const summit = { ...at(5), elevationM: 2500 };
  /** Camptocamp's tour, straight to the summit, and another source's `offKm` beside it. */
  const known = (rest: Partial<ComparableLeg> = {}) =>
    leg(1, [at(0), at(5)], { source: "camptocamp", summit, ...rest });
  const other = (offKm: number, rest: Partial<ComparableLeg> = {}) =>
    leg(2, [at(0, offKm), at(5, offKm)], {
      summit: { ...at(5, offKm), elevationM: 2510 },
      ...rest,
    });
  const skiPairs = (...legs: ComparableLeg[]) => [...relatedTours("skitouring", legs).same];

  it("matches lines up to 100 m apart, not farther", () => {
    expect(skiPairs(known(), other(0.08))).toEqual([[1, 2]]);
    expect([...relatedTours("snowshoeing", [known(), other(0.08)]).same]).toEqual([[1, 2]]);
    expect(skiPairs(known(), other(0.12))).toEqual([]);
  });

  it("needs 75 % of both lines", () => {
    const start = (km: number) => other(0, { line: [at(0, 1), at(km, 1), at(km), at(5)] });
    // Another start: the last part, up to the summit, is the same.
    expect(skiPairs(known(), start(0.2))).toEqual([[1, 2]]);
    expect(skiPairs(known(), start(1.5))).toEqual([]);
  });

  it("keeps tours to neighboring summits apart, even on the same path", () => {
    expect(skiPairs(known(), other(0, { summit: { ...at(5), elevationM: 2516 } }))).toEqual([]);
    expect(skiPairs(known({ summit: { ...at(5.2), elevationM: 2500 } }), other(0))).toEqual([]);
    expect(skiPairs(known({ summit: null }), other(0))).toEqual([]);
  });

  it("keeps two routes of one source apart", () => {
    const sac = other(0, { source: "swisstopo" });
    expect(skiPairs(sac, { ...sac, id: 3 })).toEqual([]);
  });

  it("lists a signposted trail once that a canton and SchweizMobil both have, under SchweizMobil's number", () => {
    const trail = (id: number, externalId: string, line = [at(0), at(5)]) =>
      other(0, { id, externalId, line, source: "snowshoe_trails" });
    const snowshoePairs = (...legs: ComparableLeg[]) => [...relatedTours("snowshoeing", legs).same];
    expect(snowshoePairs(trail(1, "75394"), trail(2, "187"))).toEqual([[1, 2]]);
    // A tenth of the way differs: a variant.
    expect(snowshoePairs(trail(1, "75394", [at(0, 1), at(0.25, 1), at(0.25), at(5)]), trail(2, "187"))).toEqual([]);
  });

  it("keeps two winter hiking trails of one source apart below that, as variants, though hikes would be one tour", () => {
    const trail = (id: number, line: ComparableLeg["line"]) =>
      other(0, { id, externalId: String(id), line, source: "winter_trails" });
    const [whole, start] = [
      [at(0), at(5)],
      [at(0, 0.5), at(0.5, 0.5), at(0.5), at(5)],
    ];
    const found = relatedTours("winter_hiking", [trail(1, whole), trail(2, start)]);
    expect([...found.same]).toEqual([]);
    expect(found.variants.get(1)).toEqual([2]);
    expect([...relatedTours("winter_hiking", [trail(1, whole), trail(2, whole)]).same]).toEqual([[2, 1]]);
  });

  it("lists the SAC's tour before a signposted trail, and that before Camptocamp's", () => {
    const trail = other(0, { source: "snowshoe_trails" });
    expect(skiPairs(known(), trail)).toEqual([[1, 2]]);
    expect(skiPairs(trail, other(0, { id: 3, source: "swisstopo" }))).toEqual([[2, 3]]);
  });

  it("matches hikes neither by the wider distance nor by their summit", () => {
    expect(pairs(known(), other(0.08))).toEqual([]);
    expect(pairs(known({ summit: null }), other(0.04))).toEqual([[1, 2]]);
  });
});

describe("variants", () => {
  const variants = (...legs: ComparableLeg[]) => [...relatedTours("hiking", legs).variants];
  const whole = leg(1, [at(0), at(10)]);

  it("links a tour that starts at the lift's top station with the one from the valley, both ways", () => {
    expect(variants(whole, leg(2, [at(4), at(10)]))).toEqual([
      [2, [1]],
      [1, [2]],
    ]);
  });

  it("needs 80 % of the shorter one and half of the longer one", () => {
    const leaving = (km: number) => leg(2, [at(3), at(3 + km), at(3 + km, 7 - km)]);
    expect(variants(whole, leaving(5.8))).toHaveLength(2);
    expect(variants(whole, leaving(5.4))).toEqual([]);
    expect(variants(whole, leg(2, [at(5.3), at(10)]))).toEqual([]);
  });

  it("leaves out the opposite direction, unless one goes both ways", () => {
    const oneWay = { oneWay: true };
    const back = [at(10), at(3)];
    expect(variants({ ...whole, ...oneWay }, leg(2, back, oneWay))).toEqual([]);
    expect(variants({ ...whole, ...oneWay }, leg(2, back.toReversed(), oneWay))).toHaveLength(2);
    expect(variants(whole, leg(2, back, oneWay))).toHaveLength(2);
  });

  it("links the tour shown, not the ones it stands for", () => {
    expect(variants(whole, leg(2, [at(0), at(10)]), leg(3, [at(4), at(10)]))).toEqual([
      [3, [1]],
      [1, [3]],
    ]);
  });

  it("leaves ski tours to their target", () => {
    const ski = (id: number, from: number) => leg(id, [at(from), at(10)], { summit: { ...at(10), elevationM: 2500 } });
    expect(relatedTours("skitouring", [ski(1, 0), ski(2, 4)]).variants.size).toBe(0);
  });
});
