import { expect, it } from "vitest";
import { isIn, shownWithin } from "./map-view";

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
