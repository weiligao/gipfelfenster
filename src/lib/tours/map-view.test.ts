import { describe, expect, it } from "vitest";
import { farRoutes, isIn, shownWithin } from "./map-view";

const FRAME = { width: 1000, height: 400, side: 100, top: 40 };

it("shows more than a tall box beside it, and more than a wide one above and below", () => {
  const tall = shownWithin([8, 46, 8.1, 46.32], FRAME);
  // 320 pixels for 0.32° of latitude: 360 of the 400 without the edges, 960 of the 1000.
  [7.33, 45.98, 8.77, 46.34].forEach((side, i) => expect(tall[i]).toBeCloseTo(side));
  const wide = shownWithin([8, 46, 8.8, 46.01], FRAME);
  [7.92, 45.885, 8.88, 46.125].forEach((side, i) => expect(wide[i]).toBeCloseTo(side));
});

it("comes no closer than the map does", () => {
  const [west, south, east, north] = shownWithin([8, 46, 8, 46], FRAME);
  expect(east - west).toBeCloseTo(0.0412, 3);
  expect(isIn([west, south, east, north], { lon: 8.02, lat: 46.005 })).toBe(true);
  expect(isIn([west, south, east, north], { lon: 8.03, lat: 46 })).toBe(false);
});

describe("farRoutes", () => {
  /** A route eastward from the same start. */
  const route = (km: number) => [
    { lon: 8, lat: 46.5 },
    { lon: 8 + (km / 111) * 1.5, lat: 46.5 },
  ];
  const farOf = (...kms: number[]) => [...farRoutes(new Map(kms.map((km) => [km, route(km)])))];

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
