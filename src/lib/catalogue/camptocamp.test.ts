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
  it("maps a ski tour with its access point, SAC grade, distance and Munter duration", () => {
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
    // No route length: straight line from Gruebe to the summit, 3.03 km each way.
    expect(tour?.horizontalKm).toMatchObject({
      value: { ascent: expect.closeTo(3.025, 2), descent: expect.closeTo(3.025, 2) },
      method: "calculated",
    });
    // Munter: up (3.03 + 12.5) / 4 = 3.88 h, down (3.03 + 12.5) / 10 = 1.55 h, 326.0 min.
    expect(tour?.duration).toMatchObject({ value: 326, method: "calculated", asOf: AS_OF });
  });

  it("makes one tour per winter activity of the route", () => {
    const [ski, snowshoe, ...rest] = tours(mapRoute(bothActivities, AS_OF));
    expect(rest).toEqual([]);
    // The title is trimmed: Camptocamp has " par Uf der Flue, Blatti".
    expect(ski).toMatchObject({ activity: "skitouring", title: "Fürflue: par Uf der Flue, Blatti" });
    expect(ski?.grade?.value.label).toBe("L");
    // 5.05 km each way to the Fürflue: (5.05 + 9) / 4 + (5.05 + 9) / 10 = 4.92 h.
    expect(ski?.duration?.value).toBe(295);
    expect(snowshoe).toMatchObject({ activity: "snowshoeing" });
    // R2 is shown as WT2 on the SAC snowshoe scale.
    expect(snowshoe?.grade).toMatchObject({ value: { label: "WT2", original: "R2" }, method: "parsed" });
    // Snowshoe rates 3 up, 5 down: 14.05 / 3 + 14.05 / 5 = 7.49 h.
    expect(snowshoe?.duration?.value).toBe(450);
  });

  it("splits Camptocamp's route length evenly between ascent and descent", () => {
    const [tour] = tours(mapRoute(snowshoeWithLength, AS_OF));
    expect(tour?.horizontalKm).toMatchObject({ value: { ascent: 2.45, descent: 2.45 }, method: "parsed" });
    // (2.45 + 1.75) / 3 + (2.45 + 1.75) / 5 = 1.4 + 0.84 = 2.24 h.
    expect(tour?.duration?.value).toBe(134);
  });

  it("keeps both ends of a traverse and its own descent", () => {
    const [ski] = tours(mapRoute(skiTraverse, AS_OF));
    expect(ski?.routeType).toBe("traverse");
    expect(ski?.accessPoints.map((point) => point.name)).toEqual(["Oberalppass", "Andermatt"]);
    expect(ski).toMatchObject({ ascentM: 1100, descentM: 1980 });
    // Oberalppass up to Six Madun (4.26 km), down to Andermatt (5.60 km):
    // (4.26 + 11) / 4 + (5.60 + 19.8) / 10 = 3.82 + 2.54 = 6.36 h.
    expect(ski?.horizontalKm?.value).toEqual({
      ascent: expect.closeTo(4.262, 2),
      descent: expect.closeTo(5.604, 2),
    });
    expect(ski?.duration?.value).toBe(381);

    const [snowshoe] = tours(mapRoute(snowshoeTraverse, AS_OF));
    // 12 km, 6 each way; 450 m up, 700 m down: (6 + 4.5) / 3 + (6 + 7) / 5 = 3.5 + 2.6 = 6.1 h.
    expect(snowshoe?.duration?.value).toBe(366);
  });

  it("lists a ski tour without a grade", () => {
    const [tour] = tours(mapRoute(skiWithoutGrade, AS_OF));
    expect(tour?.grade).toBeNull();
    // The top is the Sewenhütte (no summit waypoint): 1.35 km each way, 600 m.
    // (1.35 + 6) / 4 + (1.35 + 6) / 10 = 2.57 h.
    expect(tour?.duration?.value).toBe(154);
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

  it("uses the elevation alone when no distance is known", () => {
    const waypoints = skiTour.associations.waypoints.filter((waypoint) => waypoint.waypoint_type === "access");
    const [tour] = tours(mapRoute({ ...skiTour, associations: { waypoints } }, AS_OF));
    expect(tour?.horizontalKm).toBeNull();
    // 12.5 / 4 + 12.5 / 10 = 4.375 h.
    expect(tour?.duration?.value).toBe(263);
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
