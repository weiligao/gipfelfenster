import { expect, it } from "vitest";
import { servesEnd, tourKind } from "./kind";
import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

type End = Tour["accessPoints"][number];

const end = (kind: PointKind | null, hasStop: boolean): End => ({
  id: 1,
  name: "Ende",
  elevationM: 2000,
  position: { lon: 8, lat: 47 },
  forecastPage: null,
  stops: hasStop ? [{ id: "8500000", name: "Haltestelle" }] : [],
  kind,
  remote: hasStop ? null : { stopM: 1700, untimed: null },
});
const oneWay = (...accessPoints: End[]) => ({ routeType: "traverse" as const, oneWay: true, accessPoints });

it("counts a stop for a hut, summit or pass only when it is there, for other places within the import's limit", () => {
  expect((["hut", "summit", "pass"] as const).map((kind) => servesEnd(kind, 500))).toEqual([true, true, true]);
  expect((["hut", "summit", "pass"] as const).map((kind) => servesEnd(kind, 501))).toEqual([false, false, false]);
  expect([servesEnd("place", 1900), servesEnd(null, 1900)]).toEqual([true, true]);
});

it("takes a tour that starts or ends high up without a stop, or whose way down isn't drawn, for a stage", () => {
  const valley = end("stop", true);
  for (const kind of ["hut", "summit", "pass"] as const) {
    expect(tourKind(oneWay(valley, end(kind, false)), true)).toBe("stage");
    expect(tourKind(oneWay(end(kind, false), valley), true)).toBe("stage");
  }
  expect(tourKind(oneWay(valley), true)).toBe("stage");
  expect(tourKind(oneWay(valley, end("pass", true)), true)).toBe("day");
  expect(tourKind(oneWay(valley, end("place", false)), true)).toBe("other");
});
