import { describe, expect, it } from "vitest";
import type { LonLat } from "../geo";
import type { Polygon } from "../polygon";
import { NoticeAreas, NoticeLines } from "./crossing";

/** `east` and `north` in meters from 46.6° N, 8.6° E. */
const at = (east: number, north: number): LonLat => ({
  lon: 8.6 + east / (111_195 * Math.cos((46.6 * Math.PI) / 180)),
  lat: 46.6 + north / 111_195,
});
const along = (tour: LonLat[], line: LonLat[]) => new NoticeLines([["line", line]]).along(tour).get("line");

/** 2 km to the north. */
const TOUR = [at(0, 0), at(0, 2000)];

describe("NoticeLines.along", () => {
  it("finds the stretch a tour shares with a line beside it, whichever way that is drawn", () => {
    const line = [at(15, 500), at(15, 900)];
    for (const drawn of [line, line.toReversed()]) {
      const [stretch, ...others] = along(TOUR, drawn) ?? [];
      expect(others).toEqual([]);
      expect(stretch?.fromKm).toBeCloseTo(0.48, 1);
      expect(stretch?.toKm).toBeCloseTo(0.92, 1);
      expect(stretch?.line).toHaveLength(2);
    }
  });

  it("leaves out a line the tour only crosses, or that runs farther away", () => {
    expect(along(TOUR, [at(-300, 1000), at(300, 1000)])).toBeUndefined();
    expect(along(TOUR, [at(35, 500), at(35, 900)])).toBeUndefined();
  });

  it("needs 100 m of a long line, and most of a short one", () => {
    // Turns off after 60 m, and after 200 m.
    expect(along(TOUR, [at(0, 500), at(0, 560), at(400, 560)])).toBeUndefined();
    expect(along(TOUR, [at(0, 500), at(0, 700), at(400, 700)])).toHaveLength(1);
    // A bridge of 50 m, along it and across it.
    expect(along(TOUR, [at(0, 500), at(0, 550)])).toHaveLength(1);
    expect(along(TOUR, [at(-25, 500), at(25, 500)])).toBeUndefined();
  });

  it("counts a line of a few meters as a place, which a tour passes", () => {
    expect(along(TOUR, [at(5, 500), at(5, 504)])).toHaveLength(1);
    expect(along(TOUR, [at(60, 500), at(60, 504)])).toBeUndefined();
  });

  it("finds both ways of a tour that comes back on the same trail", () => {
    expect(along([at(0, 0), at(0, 1000), at(500, 1000), at(0, 1000), at(0, 0)], [at(0, 400), at(0, 700)])).toHaveLength(
      2,
    );
  });
});

describe("NoticeLines.at", () => {
  it("finds the lines a waypoint lies on", () => {
    const lines = new NoticeLines([
      ["near", [at(0, 0), at(0, 500)]],
      ["far", [at(100, 0), at(100, 500)]],
    ]);
    expect(lines.at(at(10, 250))).toEqual(["near"]);
  });
});

describe("NoticeAreas", () => {
  /** A square with its southwest corner `east` and `north` of the start. */
  const square = (east: number, north: number, size: number): Polygon[number] =>
    [
      at(east, north),
      at(east + size, north),
      at(east + size, north + size),
      at(east, north + size),
      at(east, north),
    ].map(({ lon, lat }) => [lon, lat]);
  const through = (polygons: Polygon[]) => new NoticeAreas([["zone", polygons]]).along(TOUR).get("zone");

  it("finds each part of a tour inside, also where it only crosses a corner", () => {
    expect(through([[square(-50, 500, 100)], [square(-10, 1000, 20)]])).toEqual([
      { fromKm: 0.5, toKm: 0.59 },
      { fromKm: 1, toKm: 1.01 },
    ]);
  });

  it("leaves out an area beside the tour, and a hole", () => {
    expect(through([[square(5, 500, 100)]])).toBeUndefined();
    expect(through([[square(-100, 500, 300), square(-50, 600, 100)]])).toHaveLength(2);
    expect(new NoticeAreas([["zone", [[square(-100, 0, 200), square(-50, 50, 100)]]]]).at(at(0, 100))).toEqual([]);
  });

  it("finds the areas a place is in", () => {
    const areas = new NoticeAreas([
      ["a", [[square(0, 0, 100)]]],
      ["b", [[square(50, 50, 100)]]],
    ]);
    expect(areas.at(at(75, 75))).toEqual(["a", "b"]);
    expect(areas.at(at(25, 25))).toEqual(["a"]);
  });
});
