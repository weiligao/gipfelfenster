import { describe, expect, it } from "vitest";
import { around, farRoutes, isIn } from "./map-view";

/** A route eastward from the same start. */
const route = (km: number) => [
  { lon: 8, lat: 46.5 },
  { lon: 8 + (km / 111) * 1.5, lat: 46.5 },
];
const farOf = (...kms: number[]) => [...farRoutes(new Map(kms.map((km) => [km, route(km)])))];

describe("farRoutes", () => {
  it("finds the tours of several days among day tours", () => {
    expect(farOf(1, 7, 14, 132)).toEqual([132]);
    expect(farOf(7, 64)).toEqual([64]);
  });

  it("leaves day tours of different lengths, and groups that all reach far", () => {
    expect(farOf(1, 4)).toEqual([]);
    expect(farOf(2, 2.5, 3, 8)).toEqual([]);
    expect(farOf(34, 58, 59)).toEqual([]);
    expect(farOf(60)).toEqual([]);
  });

  it("doesn't compare with a route of a single waypoint", () => {
    const routes = new Map([
      ["point", route(0).slice(0, 1)],
      ["none", []],
      ["long", route(30)],
    ]);
    expect([...farRoutes(routes)]).toEqual([]);
  });
});

it("leaves half a box's size around it", () => {
  const box = around([8, 46, 8.3, 46.1]);
  box.forEach((side, i) => expect(side).toBeCloseTo([7.85, 45.9, 8.45, 46.2][i] ?? 0));
  expect(isIn(box, { lon: 7.9, lat: 46.15 })).toBe(true);
  expect(isIn(box, { lon: 7.8, lat: 46.15 })).toBe(false);
});
