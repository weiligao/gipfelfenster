import { describe, expect, it } from "vitest";
import { highPoints } from "./high-points";
import type { LinePoint } from "./line";

/** A line north from 46.6° N with a vertex every kilometer at these elevations. */
const profile = (...elevations: (number | null)[]): LinePoint[] =>
  elevations.map((elevationM, km) => ({ lon: 8.6, lat: 46.6 + km / 111.195, elevationM }));
const found = (line: LinePoint[]) => highPoints(line).map(({ km, elevationM }) => [km, elevationM]);

describe("highPoints", () => {
  it("finds the top of a climb that is followed by a descent", () => {
    expect(found(profile(1000, 1300, 1600, 1500, 1200))).toEqual([[2, 1600]]);
  });

  it("finds each of several, but no bump of less than 200 m", () => {
    expect(found(profile(1000, 1500, 1350, 1600, 1100, 1250, 1050, 1400, 1000))).toEqual([
      [3, 1600],
      [7, 1400],
    ]);
  });

  it("finds none on a descent, or on a climb that ends at the top", () => {
    expect(found(profile(2000, 1600, 1650, 1000))).toEqual([]);
    expect(found(profile(1000, 1500, 2000, 1900))).toEqual([]);
  });

  it("finds none without elevations", () => {
    expect(found(profile(null, null))).toEqual([]);
  });
});
