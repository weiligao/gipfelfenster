import { expect, it } from "vitest";
import { labelPlaces } from "./label-places";

/** A line east from `lon`, with a point every 0.001 degrees. */
const east = (lon: number, lat: number, count: number) =>
  Array.from({ length: count }, (_, i) => [lon + i / 1000, lat] as const);

it("puts a lone line's number in its middle", () => {
  expect(labelPlaces(new Map([[1, east(8, 46.5, 41)]])).get(1)).toEqual({ lon: 8.02, lat: 46.5 });
});

it("puts each number on the stretch its line has for itself", () => {
  const shared = east(8, 46.5, 41);
  const north = Array.from({ length: 40 }, (_, i) => [8.04, 46.5 + (i + 1) / 1000] as const);
  const south = north.map(([lon, lat]) => [lon, 93 - lat] as const);
  const places = labelPlaces(
    new Map([
      [1, [...shared, ...north]],
      [2, [...shared, ...south]],
    ]),
  );
  expect(places.get(1)?.lat).toBeGreaterThan(46.505);
  expect(places.get(2)?.lat).toBeLessThan(46.495);
});

it("keeps the numbers of lines on the same way apart", () => {
  const line = east(8, 46.5, 41);
  const places = labelPlaces(
    new Map([
      [1, line],
      [2, line],
    ]),
  );
  expect(Math.abs((places.get(1)?.lon ?? 0) - (places.get(2)?.lon ?? 0))).toBeGreaterThan(0.004);
});

it("has no place without lines", () => {
  expect(labelPlaces(new Map()).size).toBe(0);
});
