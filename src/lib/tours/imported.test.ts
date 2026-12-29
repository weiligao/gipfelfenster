import { describe, expect, it } from "vitest";
import { hasTransport, preferStops, type ImportedLeg, type ImportedPlace } from "./imported";

const place = (externalId: string): ImportedPlace => ({
  externalId,
  name: `Place ${externalId}`,
  elevationM: 1500,
  position: { lon: 8, lat: 46.5 },
});

const leg = (routeType: ImportedLeg["routeType"], accessPoints: string[]): ImportedLeg => ({
  source: "camptocamp",
  record: { kind: "route", externalId: "1" },
  activity: "skitouring",
  title: "Test",
  lang: "de",
  url: "https://www.camptocamp.org/routes/1/de",
  routeType,
  accessPoints: accessPoints.map(place),
  points: [],
  ascentM: null,
  descentM: null,
  highestPointM: null,
  horizontalKm: null,
  aspects: [],
  grade: null,
  waypointOrder: null,
  line: null,
  oneWay: false,
});

const stopAt =
  (...ids: string[]) =>
  (id: string) =>
    ids.includes(id);
const kept = (tour: ImportedLeg, ...ids: string[]) =>
  preferStops(tour, stopAt(...ids)).accessPoints.map((point) => point.externalId);

describe("hasTransport", () => {
  it("needs a stop at both ends of a traverse, and at one start of a round trip", () => {
    expect(hasTransport(leg("traverse", ["a", "b"]), stopAt("a", "b"))).toBe(true);
    expect(hasTransport(leg("traverse", ["a", "b"]), stopAt("a"))).toBe(false);
    expect(hasTransport(leg("round-trip", ["a", "b"]), stopAt("b"))).toBe(true);
    expect(hasTransport(leg("round-trip", []), stopAt("a"))).toBe(false);
  });

  it("isn't enough at the start where the end isn't known", () => {
    expect(hasTransport({ ...leg("traverse", ["a"]), oneWay: true }, stopAt("a"))).toBe(false);
    expect(hasTransport(leg("traverse", ["a"]), stopAt("a"))).toBe(false);
  });
});

describe("preferStops", () => {
  it("keeps a round trip's starts with a stop, or all when none has one", () => {
    expect(kept(leg("round-trip", ["a", "b"]), "b")).toEqual(["b"]);
    expect(kept(leg("round-trip", ["a", "b"]))).toEqual(["a", "b"]);
  });

  it("keeps both ends of a traverse with a stop at one", () => {
    expect(kept(leg("traverse", ["a", "b"]), "a")).toEqual(["a", "b"]);
  });

  // Listed in another order than one does them.
  const ordered: ImportedLeg = {
    ...leg("traverse", ["b", "c", "a"]),
    waypointOrder: { externalIds: ["a", "b", "c"], method: "line" },
  };

  it.each([
    { stops: ["a", "b"], isServed: false },
    { stops: ["b", "c"], isServed: false },
    { stops: ["a", "c"], isServed: true },
  ])("keeps the ends of a traverse through a third place with stops at $stops", ({ stops, isServed }) => {
    expect(kept(ordered, ...stops)).toEqual(["b", "c", "a"]);
    expect(hasTransport(ordered, stopAt(...stops))).toBe(isServed);
  });

  it("keeps the places with a stop where the order isn't known", () => {
    expect(kept(leg("traverse", ["a", "b", "c"]), "a", "c")).toEqual(["a", "c"]);
  });
});
