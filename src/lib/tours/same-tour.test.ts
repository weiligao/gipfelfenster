import { describe, expect, it } from "vitest";
import type { LinePoint } from "./line";
import { sameTours, type ComparableLeg } from "./same-tour";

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
  ...rest,
});
const pairs = (...legs: ComparableLeg[]) => [...sameTours(legs)];

const LOOP = [at(0), at(3), at(3, 3), at(0, 3), at(0)];
const LOOP_FROM_ELSEWHERE = [at(3, 3), at(3), at(0), at(0, 3), at(3, 3)];

describe("sameTours", () => {
  it("lists Camptocamp's tour, and within a source the lowest route number", () => {
    const line = [at(0), at(10)];
    expect(pairs(leg(1, line), leg(2, line, { source: "camptocamp" }))).toEqual([[1, 2]]);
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

  it("keeps two of Camptocamp's routes apart: each has its own reports", () => {
    const line = [at(0), at(10)];
    const source = { source: "camptocamp" } as const;
    expect(pairs(leg(1, line, source), leg(2, line, source), leg(3, line))).toEqual([[3, 1]]);
  });

  it("doesn't join two tours through a third", () => {
    // 2 is like 1, and 3 is like 2, but 3 shares too little with 1, the one listed.
    const shifted = (from: number) => [at(from), at(from + 10)];
    expect(pairs(leg(1, shifted(0)), leg(2, shifted(1.2)), leg(3, shifted(2.4)))).toEqual([[2, 1]]);
  });
});
