import { describe, expect, it } from "vitest";
import { mapRoute, type CatalogueTour, type RouteMapping } from "./camptocamp";
import bothActivities from "./fixtures/route-1190193.json";
import snowshoeWithLength from "./fixtures/route-1288231.json";
import snowshoeTraverse from "./fixtures/route-1489451.json";
import skiTraverse from "./fixtures/route-157754.json";
import traverseToHut from "./fixtures/route-1603684.json";
import noAccessPoint from "./fixtures/route-1717732.json";
import skiWithoutGrade from "./fixtures/route-1968037.json";
import skiTour from "./fixtures/route-48889.json";
import multiDay from "./fixtures/route-801403.json";

// Fixtures: Camptocamp routes (CC BY-SA 3.0) fetched in December 2026, trimmed to the
// fields the import reads. They contain no outings, images or author data.

const AS_OF = "2026-12-13T03:00:00.000Z";

function tours(mapping: RouteMapping): CatalogueTour[] {
  if (!mapping.ok) {
    throw new Error(`expected tours, got exclusion "${mapping.reason}"`);
  }
  return mapping.tours;
}

describe("mapRoute", () => {
  it("maps a ski tour with its access point, SAC grade and calculated duration", () => {
    const [tour, ...rest] = tours(mapRoute(skiTour, AS_OF));
    expect(rest).toEqual([]);
    expect(tour).toMatchObject({
      routeId: 48889,
      activity: "skitouring",
      title: "Landvogtehore / Klein Gsür: Von Färmel durch das Rügge Tälti",
      lang: "de",
      url: "https://www.camptocamp.org/routes/48889/de",
      routeType: "round-trip",
      ascentM: 1250,
      descentM: 1250,
      highestPointM: 2615,
      aspects: ["W"],
    });
    expect(tour?.accessPoints).toEqual([
      {
        waypointId: 133654,
        name: "Gruebe (Färmeltal)",
        elevationM: 1650,
        position: { lon: expect.closeTo(7.4854, 3), lat: expect.closeTo(46.516, 3) },
      },
    ]);
    // Ski grades are converted from the French alpine scale, so they are "parsed".
    expect(tour?.grade).toEqual({
      value: { scale: "sac-ski", label: "WS+", original: "PD+", rank: 5 },
      source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/48889/de" },
      licence: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
      asOf: AS_OF,
      method: "parsed",
    });
    // 1,250 m at 375 m/h = 3 h 20 min, plus 25 % for the descent.
    expect(tour?.duration).toMatchObject({ value: 250, method: "calculated", asOf: AS_OF });
  });

  it("makes one tour per winter activity of the route", () => {
    const [ski, snowshoe, ...rest] = tours(mapRoute(bothActivities, AS_OF));
    expect(rest).toEqual([]);
    // The title is trimmed: Camptocamp has " par Uf der Flue, Blatti".
    expect(ski).toMatchObject({ activity: "skitouring", title: "Fürflue: par Uf der Flue, Blatti" });
    expect(ski?.grade?.value.label).toBe("L");
    // 900 m: 2 h 24 min up, plus 25 %.
    expect(ski?.duration?.value).toBe(180);
    expect(snowshoe).toMatchObject({ activity: "snowshoeing" });
    // R2 is shown as WT2 on the SAC snowshoe scale.
    expect(snowshoe?.grade).toMatchObject({ value: { label: "WT2", original: "R2" }, method: "parsed" });
    // No distance: 900 m up (3 h) and down (1.8 h) = 4.8 h, plus 20 % = 345.6 min.
    expect(snowshoe?.duration?.value).toBe(346);
  });

  it("uses the route length for snowshoe tours", () => {
    const [tour] = tours(mapRoute(snowshoeWithLength, AS_OF));
    // 4.9 km = 1.225 h horizontal; 175 m up and down = 0.933 h vertical.
    // 1.225 + 0.467 = 1.692 h, plus 20 % = 121.8 min.
    expect(tour?.duration?.value).toBe(122);
  });

  it("keeps both ends of a traverse and its own descent", () => {
    const [ski] = tours(mapRoute(skiTraverse, AS_OF));
    expect(ski?.routeType).toBe("traverse");
    expect(ski?.accessPoints.map((point) => point.name)).toEqual(["Oberalppass", "Andermatt"]);
    expect(ski).toMatchObject({ ascentM: 1100, descentM: 1980 });
    // The ski formula uses the ascent only: 1,100 m → 176 min, plus 25 %.
    expect(ski?.duration?.value).toBe(220);

    const [snowshoe] = tours(mapRoute(snowshoeTraverse, AS_OF));
    // 12 km = 3 h horizontal; 450 m up (1.5 h) and 700 m down (1.4 h) = 2.9 h vertical.
    // 3 + 1.45 = 4.45 h, plus 20 % = 320.4 min.
    expect(snowshoe?.duration?.value).toBe(320);
  });

  it("lists a ski tour without a grade", () => {
    const [tour] = tours(mapRoute(skiWithoutGrade, AS_OF));
    expect(tour?.grade).toBeNull();
    expect(tour?.duration?.value).toBe(120);
  });

  it.each([
    ["no-access-point", noAccessPoint],
    // "Arosa to Ramozhütte": one way, ending at a hut (kept for hut tours later).
    ["no-end-point", traverseToHut],
    ["multi-day", multiDay],
  ])("excludes a route with reason %s", (reason, route) => {
    expect(mapRoute(route, AS_OF)).toEqual({ ok: false, reason });
  });

  it("excludes a route without ski or snowshoe activity", () => {
    expect(mapRoute({ ...skiTour, activities: ["hiking"] }, AS_OF)).toEqual({
      ok: false,
      reason: "no-winter-activity",
    });
  });

  it("assumes the descent equals the ascent when Camptocamp leaves it empty", () => {
    const [tour] = tours(mapRoute({ ...skiTour, height_diff_down: null }, AS_OF));
    expect(tour?.descentM).toBe(1250);
  });

  it("fills gaps in optional fields", () => {
    const route = {
      ...snowshoeWithLength,
      elevation_max: null,
      orientations: null,
      snowshoe_rating: null,
      locales: [{ lang: "fr", title: "Passage par le lac Retaud", title_prefix: null }],
      associations: {
        waypoints: snowshoeWithLength.associations.waypoints.map((waypoint) => ({ ...waypoint, locales: [] })),
      },
    };
    const [tour] = tours(mapRoute(route, AS_OF));
    expect(tour).toMatchObject({ title: "Passage par le lac Retaud", highestPointM: null, aspects: [], grade: null });
    expect(tour?.accessPoints.map((point) => point.name)).toEqual([""]);
  });

  it("ignores access points without coordinates", () => {
    // Without Oberalppass, the traverse has only one usable end left.
    const OBERALPPASS = 108245;
    const waypoints = skiTraverse.associations.waypoints.map((waypoint) =>
      waypoint.document_id === OBERALPPASS ? { ...waypoint, geometry: null } : waypoint,
    );
    expect(mapRoute({ ...skiTraverse, associations: { waypoints } }, AS_OF)).toEqual({
      ok: false,
      reason: "no-end-point",
    });
  });

  it("leaves the duration unknown without an ascent, so the user can choose to include it", () => {
    for (const heightDiffUp of [null, 0]) {
      const [tour] = tours(mapRoute({ ...skiTour, height_diff_up: heightDiffUp, height_diff_down: null }, AS_OF));
      expect(tour).toMatchObject({ ascentM: null, descentM: null, duration: null });
    }
  });

  it("counts a route that can also be done as a round trip as a round trip", () => {
    const route = { ...skiTraverse, route_types: ["return_same_way", "traverse"] };
    expect(tours(mapRoute(route, AS_OF))[0]?.routeType).toBe("round-trip");
  });

  it("assumes a round trip when Camptocamp gives no route type", () => {
    for (const routeTypes of [null, []]) {
      expect(tours(mapRoute({ ...skiTour, route_types: routeTypes }, AS_OF))[0]?.routeType).toBe("round-trip");
    }
  });

  it.each([
    ["not an object", null],
    ["no locale", { ...skiTour, locales: [] }],
    [
      "a malformed geometry",
      { ...skiTour, associations: { waypoints: [{ ...skiTour.associations.waypoints[0], geometry: { geom: "{" } }] } },
    ],
    ["a missing ID", { ...skiTour, document_id: undefined }],
  ])("reports a record with %s as invalid", (_case, route) => {
    expect(mapRoute(route, AS_OF)).toEqual({ ok: false, reason: "invalid" });
  });
});
