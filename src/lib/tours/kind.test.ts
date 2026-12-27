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
  remote: hasStop ? null : { stopM: 1700 },
});
const at = (url: string) => ({ source: "wanderland" as const, url, fetchedAt: "2026-12-27T00:00:00.000Z" });
const oneWay = (...accessPoints: End[]) => ({
  routeType: "traverse" as const,
  oneWay: true,
  accessPoints,
  sources: [at("https://schweizmobil.ch/de/wanderland/route-933")] as Tour["sources"],
  alsoAt: [] as Tour["alsoAt"],
});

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

it("takes a numbered stage of a signposted route for a stage, unless it is a day tour", () => {
  const stage = at("https://schweizmobil.ch/de/wanderland/route-6/etappe-15");
  const withStops = oneWay(end("stop", true), end("stop", true));
  const without = oneWay(end("stop", true), end(null, false));
  expect(tourKind({ ...withStops, sources: [stage] }, true)).toBe("day");
  expect(tourKind({ ...withStops, sources: [stage] }, false)).toBe("stage");
  expect(tourKind({ ...without, sources: [stage] }, true)).toBe("stage");
  expect(tourKind({ ...without, alsoAt: [{ ...stage, id: 2, title: "Etappe 15" }] }, true)).toBe("stage");
  expect([tourKind(withStops, false), tourKind(without, true)]).toEqual(["other", "other"]);
});
