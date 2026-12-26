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
    [],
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

it("keeps the tour's own waypoint where both have one", () => {
  // 0.001° of latitude are 111 m.
  const own = [point(2, "summit", 46.6, 2700)];
  const borrowed = [point(3, "pass", 46.501, 2498), point(4, "summit", 46.601, 2701)];
  const { points, order } = withBorrowed(
    own,
    [],
    borrowed,
    [10, 2],
    share([
      [10, 0],
      [3, 0.41],
      [2, 0.9],
    ]),
  );
  expect(points.map(({ id }) => id)).toEqual([2, 3]);
  expect(order).toEqual([10, 3, 2]);
});

it("leaves the order unknown when it is", () => {
  expect(withBorrowed([], [], [point(1, "hut", 46.5, 2000)], null, share([])).order).toBeNull();
});

it("adds a named place next to one that only fills a gap, and a crag next to any", () => {
  // 0.001° of latitude are 111 m.
  const added = (own: Point["kind"], borrowed: Point["kind"]) =>
    withBorrowed([point(1, own, 46.5, 2000)], [], [point(2, borrowed, 46.501, 2000)], null, share([])).points.length ===
    2;
  expect(added("stop", "hut")).toBe(true);
  expect(added("lift", "hut")).toBe(false);
  expect(added("summit", "crag")).toBe(true);
  expect(added("crag", "crag")).toBe(false);
});

it("doesn't borrow what only fills a gap there", () => {
  expect(
    withBorrowed([], [], [point(1, "top", 46.5, 2000), point(2, "stop", 46.6, 900)], null, share([])).points,
  ).toEqual([]);
});

it("doesn't list a hut again that the tour starts at: Agassizhorn from the Finsteraarhornhütte", () => {
  const start = (kind: "hut" | "stop" | null) => [{ kind, position: { lon: 8, lat: 46.501 } }];
  const added = (kind: "hut" | "stop" | null, borrowed: Point["kind"] = "hut") =>
    withBorrowed([], start(kind), [point(1, borrowed, 46.5, 3048)], null, share([])).points.length === 1;
  expect(added("hut")).toBe(false);
  // A start with the name of its stop or its source's doesn't stand for the hut there.
  expect(added("stop")).toBe(true);
  expect(added(null)).toBe(true);
  expect(added("hut", "crag")).toBe(true);
});
