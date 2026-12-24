import { describe, expect, it } from "vitest";
import { withStops, type ImportedLeg, type ImportedPlace, type NearestStop } from "./imported";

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
  climbMethod: "stated",
  highestPointM: null,
  horizontalKm: null,
  aspects: [],
  grade: null,
  waypointOrder: null,
  line: null,
  oneWay: false,
});

const stop = (stopId: string, distanceM: number): NearestStop => ({ stopId, distanceM });

describe("withStops", () => {
  const traverse = leg("traverse", ["a", "b"]);

  it("keeps a traverse whose ends both have a stop", () => {
    const result = withStops(traverse, (id) => stop(`s${id}`, 100));
    expect(result.ok && result.leg.accessPoints.map((point) => point.stop)).toEqual([stop("sa", 100), stop("sb", 100)]);
  });

  it("excludes a traverse with a stop at one end only", () => {
    const result = withStops(traverse, (id) => (id === "a" ? stop("s1", 100) : null));
    expect(result).toEqual({ ok: false, reason: "no-stop-nearby" });
  });

  it("keeps a round trip's access points that have a stop, and needs one", () => {
    const roundTrip = leg("round-trip", ["a", "b"]);
    const result = withStops(roundTrip, (id) => (id === "b" ? stop("s1", 1500) : null));
    expect(result.ok && result.leg.accessPoints.map((point) => point.externalId)).toEqual(["b"]);
    expect(withStops(roundTrip, () => null)).toEqual({ ok: false, reason: "no-stop-nearby" });
  });
});
