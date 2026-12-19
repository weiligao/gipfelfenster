import { describe, expect, it } from "vitest";
import { mapRoute, type MappedTour } from "./route";
import { coverageMarkdown, coverageOf, routeOutcome, withStops, type NearestStop } from "./day-tours";
import route157754 from "./fixtures/route-157754.json";
import route1190193 from "./fixtures/route-1190193.json";
import route1717732 from "./fixtures/route-1717732.json";

const ASOF = "2026-12-13T00:00:00Z";

function toursOf(raw: unknown): MappedTour[] {
  const mapping = mapRoute(raw, ASOF);
  if (!mapping.ok) {
    throw new Error(mapping.reason);
  }
  return mapping.tours;
}

const stop = (stopId: string, distanceM: number): NearestStop => ({ stopId, distanceM });

function only<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error("missing fixture value");
  }
  return value;
}

// 157754 is the Oberalppass → Andermatt traverse; 1190193 a round trip, ski and snowshoe.
const traverse = only(toursOf(route157754)[0]);
const roundTrip = toursOf(route1190193);
const [oberalp, andermatt] = traverse.accessPoints;

describe("withStops", () => {
  it("keeps a traverse whose ends both have a stop", () => {
    const result = withStops(traverse, (id) => stop(`s${id}`, 100));
    expect(result.ok && result.tour.accessPoints.map((point) => point.stop)).toEqual([
      stop(`s${oberalp?.waypointId}`, 100),
      stop(`s${andermatt?.waypointId}`, 100),
    ]);
  });

  it("excludes a traverse with a stop at one end only", () => {
    const result = withStops(traverse, (id) => (id === oberalp?.waypointId ? stop("s1", 100) : null));
    expect(result).toEqual({ ok: false, reason: "no-stop-nearby" });
  });

  it("keeps a round trip with one access point that has a stop", () => {
    const tour = only(roundTrip[0]);
    const result = withStops(tour, () => stop("s1", 1500));
    expect(result.ok && result.tour.accessPoints).toHaveLength(tour.accessPoints.length);
    expect(withStops(tour, () => null)).toEqual({ ok: false, reason: "no-stop-nearby" });
  });
});

describe("routeOutcome and coverage", () => {
  const outcomes = [
    routeOutcome(mapRoute(route1190193, ASOF), () => stop("s1", 300)),
    routeOutcome(mapRoute(route157754, ASOF), () => null),
    routeOutcome(mapRoute(route1717732, ASOF), () => stop("s1", 300)),
  ];

  it("counts usable routes, tours per activity and exclusions by reason", () => {
    expect(coverageOf(outcomes)).toEqual({
      routes: 3,
      usable: 1,
      tours: { skitouring: 1, snowshoeing: 1 },
      excluded: { "no-stop-nearby": 1, "no-access-point": 1 },
    });
  });

  it("writes a Markdown summary", () => {
    expect(coverageMarkdown(coverageOf(outcomes))).toBe(
      [
        "**1 of 3 routes usable** (33 %).",
        "",
        "| Tour type | Tours |",
        "|---|---|",
        "| Ski tours | 1 |",
        "| Snowshoe tours | 1 |",
        "| Hikes | 0 |",
        "| Via ferrata tours | 0 |",
        "| High alpine tours | 0 |",
        "| Climbing | 0 |",
        "| Ice climbing | 0 |",
        "| Mountain bike tours | 0 |",
        "",
        "| Excluded | Routes |",
        "|---|---|",
        "| No access point (often starts at a hut) | 1 |",
        "| No stop within 2 km of the access point (a traverse: of both ends) | 1 |",
        "",
      ].join("\n"),
    );
    expect(coverageMarkdown(coverageOf([]))).toContain("**0 of 0 routes usable** (0 %)");
  });
});
