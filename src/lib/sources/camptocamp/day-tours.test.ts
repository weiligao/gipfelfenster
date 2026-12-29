import { describe, expect, it } from "vitest";
import { mapRoute } from "./route";
import { toursWithApproaches } from "./approaches";
import climb from "./fixtures/route-1562829.json";
import { coverageMarkdown, coverageOf } from "./day-tours";
import route157754 from "./fixtures/route-157754.json";
import route1190193 from "./fixtures/route-1190193.json";
import route1717732 from "./fixtures/route-1717732.json";
import { NamedPlaces } from "../../tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

const ASOF = "2026-12-13T00:00:00Z";

describe("coverage", () => {
  const mappings = [
    mapRoute(route1190193, NO_NAMES, ASOF),
    mapRoute(route157754, NO_NAMES, ASOF),
    mapRoute(route1717732, NO_NAMES, ASOF),
    mapRoute({ ...route1190193, activities: ["paragliding"] }, NO_NAMES, ASOF),
  ];
  const first = mappings[0]?.ok ? mappings[0].tours[0]?.accessPoints[0]?.externalId : undefined;
  const coverage = coverageOf(mappings, toursWithApproaches(mappings), (id) => id === first);

  it("counts tours per activity, what they lack and what was left out", () => {
    expect(coverage).toEqual({
      routes: 4,
      usable: 3,
      tours: { skitouring: 2, snowshoeing: 2 },
      excluded: { "no-tour-activity": 1 },
      lacking: { stop: 1, start: 1 },
      fromCrag: { starts: 0, links: 0 },
    });
  });

  it("counts the climbs that got a start or a link from their crag's page", () => {
    const start = { externalId: "277388", name: "Salvan", elevationM: 930, position: { lon: 7.02, lat: 46.12 } };
    const approachUrl = "https://www.camptocamp.org/waypoints/277387/fr";
    const climbs = [
      { approachUrl, start },
      { approachUrl, start: null },
      { approachUrl: null, start },
      { approachUrl, start },
    ].map((crag, i) =>
      // Two tour types of one route are one climb.
      mapRoute(
        { ...climb, document_id: i, activities: ["rock_climbing", "mountain_climbing"] },
        NO_NAMES,
        ASOF,
        new Map([["277387", crag]]),
      ),
    );
    expect(coverageOf(climbs, toursWithApproaches(climbs), () => true).fromCrag).toEqual({ starts: 3, links: 3 });
  });

  it("writes a Markdown summary", () => {
    expect(coverageMarkdown(coverage)).toBe(
      [
        "**3 of 4 routes usable** (75 %).",
        "",
        "| Tour type | Tours |",
        "|---|---|",
        "| Ski tours | 2 |",
        "| Snowshoe tours | 2 |",
        "| Hikes | 0 |",
        "| Via ferrata tours | 0 |",
        "| High alpine tours | 0 |",
        "| Climbing | 0 |",
        "| Ice climbing | 0 |",
        "| Mountain bike tours | 0 |",
        "",
        "| Imported, but | Routes |",
        "|---|---|",
        "| Start not known | 1 |",
        "| No stop within 2 km of the start (a traverse: of both ends) | 1 |",
        "",
        "From the page of their crag, 0 climbs got a start and 0 a link to the approach.",
        "",
        "| Left out | Routes |",
        "|---|---|",
        "| None of the imported activities (e.g. only paragliding) | 1 |",
        "",
      ].join("\n"),
    );
    expect(coverageMarkdown(coverageOf([], [], () => true))).toContain("**0 of 0 routes usable** (0 %)");
  });
});
