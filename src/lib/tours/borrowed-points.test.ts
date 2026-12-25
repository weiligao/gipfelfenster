import { expect, it } from "vitest";
import { withBorrowed } from "./borrowed-points";
import type { Tour } from "./loaded";

type Point = Tour["points"][number];
const point = (id: number, kind: Point["kind"], lat: number, elevationM: number): Point => ({
  id,
  kind,
  name: `${kind} ${id}`,
  elevationM,
  position: { lon: 8, lat },
  forecastPage: null,
});
const share = (entries: [number, number][]) => new Map(entries);

it("adds the named waypoints in the order along the line", () => {
  const { points, order } = withBorrowed(
    [point(1, "summit", 46.5, 2500)],
    [point(2, "hut", 46.45, 1900), point(3, "pass", 46.55, 2300)],
    [10, 1, 11],
    share([
      [10, 0],
      [2, 0.3],
      [1, 0.5],
      [3, 0.8],
      [11, 1],
    ]),
  );
  expect(points.map(({ id }) => id)).toEqual([1, 3, 2]);
  expect(order).toEqual([10, 2, 1, 3, 11]);
});

it("replaces a high point by the named place there, and keeps the tour's own named ones", () => {
  // 0.001° of latitude are 111 m.
  const own = [point(1, "high-point", 46.5, 2500), point(2, "summit", 46.6, 2700)];
  const borrowed = [point(3, "pass", 46.501, 2498), point(4, "summit", 46.601, 2701)];
  const { points, order } = withBorrowed(
    own,
    borrowed,
    [10, 1, 2],
    share([
      [10, 0],
      [1, 0.4],
      [3, 0.41],
      [2, 0.9],
    ]),
  );
  expect(points.map(({ id }) => id)).toEqual([2, 3]);
  expect(order).toEqual([10, 3, 2]);
});

it("leaves the order unknown when it is", () => {
  expect(withBorrowed([], [point(1, "hut", 46.5, 2000)], null, share([])).order).toBeNull();
});
