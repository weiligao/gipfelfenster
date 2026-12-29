import { describe, expect, it } from "vitest";
import type { ImportedLeg } from "../../tours/imported";
import { camptocampActivitiesOf } from "./record";
import { mapRoute, type RouteMapping } from "./route";
import bothActivities from "./fixtures/route-1190193.json";
import snowshoeWithLength from "./fixtures/route-1288231.json";
import snowshoeTraverse from "./fixtures/route-1489451.json";
import skiTraverse from "./fixtures/route-157754.json";
import traverseToHut from "./fixtures/route-1603684.json";
import noAccessPoint from "./fixtures/route-1717732.json";
import skiWithoutGrade from "./fixtures/route-1968037.json";
import traverseBetweenTowns from "./fixtures/route-297882.json";
import traverseOverDuana from "./fixtures/route-141842.json";
import traverseToPreda from "./fixtures/route-51709.json";
import traverseToLenk from "./fixtures/route-338873.json";
import skiTour from "./fixtures/route-48889.json";
import viaFerrata from "./fixtures/route-1038906.json";
import alpineTour from "./fixtures/route-1794291.json";
import iceClimb from "./fixtures/route-1871044.json";
import rockClimb from "./fixtures/route-1946758.json";
import hike from "./fixtures/route-1944951.json";
import mountainBike from "./fixtures/route-1920674.json";
import { NamedPlaces } from "../../tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

// Fixtures: Camptocamp routes (CC BY-SA 3.0) fetched in December 2026, trimmed to the
// fields the import reads. They contain no outings, images or author data.

const AS_OF = "2026-12-13T03:00:00.000Z";

function tours(mapping: RouteMapping): ImportedLeg[] {
  if (!mapping.ok) {
    throw new Error(`expected tours, got exclusion "${mapping.reason}"`);
  }
  return mapping.tours;
}

describe("camptocampActivitiesOf", () => {
  it("lists Camptocamp's activities for tour types", () => {
    expect(camptocampActivitiesOf(["skitouring", "snowshoeing"])).toEqual(["skitouring", "snowshoeing"]);
    expect(camptocampActivitiesOf(["mountaineering"])).toEqual(["mountain_climbing", "snow_ice_mixed"]);
  });
});

describe("mapRoute", () => {
  it("maps a ski tour with its access point, SAC grade, and distance", () => {
    const [tour, ...rest] = tours(mapRoute(skiTour, NO_NAMES, AS_OF));
    expect(rest).toEqual([]);
    expect(tour).toMatchObject({
      source: "camptocamp",
      record: { kind: "route", externalId: "48889" },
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
        externalId: "133654",
        name: "Gruebe (Färmeltal)",
        elevationM: 1650,
        position: { lon: expect.closeTo(7.4854, 3), lat: expect.closeTo(46.516, 3) },
      },
    ]);
    // Ski grades are converted from the French alpine scale, so they are "parsed".
    expect(tour?.grade).toEqual({
      value: { scale: "sac-ski", label: "WS+", original: "PD+", rank: 5 },
      source: { name: "Camptocamp", url: "https://www.camptocamp.org/routes/48889/de" },
      license: { name: "CC BY-SA 3.0", url: "https://creativecommons.org/licenses/by-sa/3.0/" },
      asOf: AS_OF,
      method: "parsed",
    });
    // No route length: straight line from Gruebe to the summit, 3.03 km each way.
    expect(tour?.horizontalKm).toMatchObject({
      value: { ascent: expect.closeTo(3.025, 2), descent: expect.closeTo(3.025, 2) },
      method: "calculated",
    });
  });

  it("makes one tour per tour type of the route", () => {
    const [ski, snowshoe, ...rest] = tours(mapRoute(bothActivities, NO_NAMES, AS_OF));
    expect(rest).toEqual([]);
    // The title is trimmed: Camptocamp has " par Uf der Flue, Blatti".
    expect(ski).toMatchObject({ activity: "skitouring", title: "Fürflue: par Uf der Flue, Blatti" });
    expect(ski?.grade?.value.label).toBe("L");
    expect(snowshoe).toMatchObject({ activity: "snowshoeing" });
    // R2 is shown as WT2 on the SAC snowshoe scale.
    expect(snowshoe?.grade).toMatchObject({ value: { label: "WT2", original: "R2" }, method: "parsed" });
  });

  it("splits Camptocamp's route length evenly between ascent and descent", () => {
    const [tour] = tours(mapRoute(snowshoeWithLength, NO_NAMES, AS_OF));
    expect(tour?.horizontalKm).toMatchObject({ value: { ascent: 2.45, descent: 2.45 }, method: "parsed" });
  });

  it("keeps both ends of a traverse and its own descent", () => {
    const [ski] = tours(mapRoute(skiTraverse, NO_NAMES, AS_OF));
    expect(ski?.routeType).toBe("traverse");
    expect(ski?.accessPoints.map((point) => point.name)).toEqual(["Oberalppass", "Andermatt"]);
    expect(ski).toMatchObject({ ascentM: 1100, descentM: 1980 });
    // Both summits and the hut on the way count as weather points.
    expect(ski?.points.map((point) => [point.kind, point.name, point.elevationM])).toEqual([
      ["summit", "Martschalstock", 2743],
      ["summit", "Six Madun / Badus", 2928],
      ["hut", "Maighels Camona da  CAS", 2314],
    ]);
    // Oberalppass up to Six Madun (4.26 km), down to Andermatt (5.60 km).
    expect(ski?.horizontalKm?.value).toEqual({
      ascent: expect.closeTo(4.262, 2),
      descent: expect.closeTo(5.604, 2),
    });

    const [snowshoe] = tours(mapRoute(snowshoeTraverse, NO_NAMES, AS_OF));
    expect(snowshoe?.routeType).toBe("traverse");
  });

  it("has a hut that is listed as an end and as a hut once: the Hospice du Grand-Saint-Bernard", () => {
    const [plain] = tours(mapRoute(skiTraverse, NO_NAMES, AS_OF));
    const hut = plain?.points.find(({ kind }) => kind === "hut");
    const { associations } = skiTraverse;
    // The traverse's end moved to its hut: Camptocamp has the hut and a parking lot next to it.
    const [, access] = associations.waypoints.filter(({ waypoint_type: type }) => type === "access");
    const hutWaypoint = associations.waypoints.find(({ waypoint_type: type }) => type === "hut");
    if (!hut || !access || !hutWaypoint) {
      throw new Error("The fixture has changed");
    }
    const waypoints = associations.waypoints.map((waypoint) =>
      waypoint === access ? { ...access, geometry: hutWaypoint.geometry, elevation: hutWaypoint.elevation } : waypoint,
    );
    const { position } = hut;
    const names = new NamedPlaces([
      { id: "maighels", kind: "hut", name: "Camona da Maighels CAS", position, elevationM: hut.elevationM ?? 0 },
    ]);
    const [tour] = tours(mapRoute({ ...skiTraverse, associations: { waypoints } }, names, AS_OF));
    expect(tour?.accessPoints.map(({ externalId }) => externalId)).toContain("place-maighels");
    const listed = new Map([...(tour?.accessPoints ?? []), ...(tour?.points ?? [])].map((p) => [p.externalId, p.name]));
    expect([...listed.values()].filter((name) => name === "Camona da Maighels CAS")).toHaveLength(1);
  });

  it("has a place listed as two types once: a hut that is also a pass, a waterfall that is also the start", () => {
    const listed = (route: typeof hike | typeof iceClimb, types: string[], elevations: number[]) => {
      const [first] = route.associations.waypoints;
      const waypoints = types.map((type, i) => ({
        ...first,
        document_id: i + 1,
        waypoint_type: type,
        elevation: elevations[i],
      }));
      const [tour] = tours(mapRoute({ ...route, associations: { waypoints } }, NO_NAMES, AS_OF));
      return {
        ends: tour?.accessPoints.map(({ externalId }) => externalId),
        points: tour?.points.map(({ externalId, kind }) => [externalId, kind]),
      };
    };
    // Anenhütte and Cavaglia.
    expect(listed(hike, ["pass", "hut"], [2358, 2358]).points).toEqual([["2", "hut"]]);
    expect(listed(iceClimb, ["access", "waterfall"], [1703, 1703])).toEqual({
      ends: ["2"],
      points: [["2", "waterfall"]],
    });
    // Ponte Brolla: the crag is well above the stop of the same name.
    expect(listed(iceClimb, ["access", "waterfall"], [254, 450])).toEqual({
      ends: ["1"],
      points: [["2", "waterfall"]],
    });
  });

  describe("bisses and localities", () => {
    const [base] = hike.associations.waypoints;
    /** On a line to the north, 2.2 km long; Web Mercator meters from its start. */
    const START = [830_000, 5_830_000] as const;
    const bisse = (north: number, type = "bisse", east = 0) => ({
      ...base,
      document_id: 7,
      waypoint_type: type,
      elevation: 1500,
      locales: [{ lang: "fr", title: "Bisse de Milleri" }],
      geometry: { geom: JSON.stringify({ type: "Point", coordinates: [START[0] + east, START[1] + north] }) },
    });
    const line = {
      geom_detail: JSON.stringify({
        type: "LineString",
        coordinates: [
          [START[0], START[1], 1500],
          [START[0], START[1] + 3200, 1550],
        ],
      }),
    };
    const map = (waypoint: ReturnType<typeof bisse>, geometry: object | null = line) => {
      const raw = { ...hike, route_types: ["traverse"], geometry, associations: { waypoints: [waypoint] } };
      return tours(mapRoute(raw, NO_NAMES, AS_OF))[0];
    };

    it("are waypoints", () => {
      expect(map(bisse(1600))?.points).toMatchObject([{ kind: "bisse", name: "Bisse de Milleri" }]);
      expect(map(bisse(1600, "locality"))?.points).toMatchObject([{ kind: "place", name: "Bisse de Milleri" }]);
    });

    it("are left out far from the route's line, but not without one", () => {
      expect(map(bisse(1600, "bisse", 1500))?.points).toEqual([]);
      expect(map(bisse(1600, "bisse", 1500), null)?.points).toHaveLength(1);
    });

    it("name an end only where swisstopo has no place", () => {
      const raw = { ...hike, route_types: ["traverse"], geometry: line, associations: { waypoints: [bisse(80)] } };
      const { position } = map(bisse(0))!.accessPoints[0]!;
      const stop = { id: "1", kind: "stop" as const, name: "Halt", position, elevationM: 1500 };
      const [tour] = tours(mapRoute(raw, new NamedPlaces([stop]), AS_OF));
      expect(tour?.accessPoints[0]?.name).toBe("Halt");
    });

    it("name an end that has no name, as one waypoint", () => {
      const tour = map(bisse(80));
      expect(tour?.accessPoints[0]?.name).toBe("Bisse de Milleri");
      expect(tour?.points.map(({ externalId }) => externalId)).toEqual([tour?.accessPoints[0]?.externalId]);
    });
  });

  it("orders the waypoints along the route's line, where it has one", () => {
    const name = (leg: ImportedLeg | undefined, id: string) =>
      [...(leg?.accessPoints ?? []), ...(leg?.points ?? [])].find((place) => place.externalId === id)?.name;
    // A traverse: its line starts at the stop, about 1 km from the Les Paccots waypoint.
    const [traverse] = tours(mapRoute(snowshoeTraverse, NO_NAMES, AS_OF));
    expect(traverse?.waypointOrder?.method).toBe("line");
    expect(traverse?.waypointOrder?.externalIds.map((id) => name(traverse, id))).toEqual([
      "Les Paccots",
      "Niremont",
      "Semsales - gare",
    ]);
    // Out and back.
    const [outAndBack] = tours(mapRoute(hike, NO_NAMES, AS_OF));
    expect(outAndBack?.waypointOrder?.externalIds.map((id) => name(outAndBack, id))).toEqual(["Les Cases", "Corbé"]);
  });

  it("goes the way the stated ascent and descent say, whichever end is listed first", () => {
    const { associations } = skiTraverse;
    const listed = { ...associations, waypoints: associations.waypoints.toReversed() };
    const [traverse] = tours(mapRoute({ ...skiTraverse, associations: listed }, NO_NAMES, AS_OF));
    const ends = new Map(traverse?.accessPoints.map(({ externalId, name }) => [externalId, name]));
    const order = traverse?.waypointOrder?.externalIds ?? [];
    expect([ends.get(order[0] ?? ""), ends.get(order.at(-1) ?? "")]).toEqual(["Oberalppass", "Andermatt"]);
  });

  it("goes the way the title says, else ascent and descent, else the description", () => {
    const [start, end] = skiTraverse.associations.waypoints.filter(({ waypoint_type: type }) => type === "access");
    const [locale] = skiTraverse.locales;
    const from = (change: object) => {
      const [tour] = tours(mapRoute({ ...skiTraverse, ...change }, NO_NAMES, AS_OF));
      const first = tour?.waypointOrder?.externalIds[0];
      return tour?.accessPoints.find(({ externalId }) => externalId === first)?.name;
    };
    const unclear = { height_diff_up: null, height_diff_down: null, locales: [{ ...locale, title: "Traversée" }] };
    const mentions = (...waypoints: (typeof start)[]) => ({ mentioned: waypoints.map((at) => at?.document_id ?? 0) });
    // Its values say Oberalppass to Andermatt.
    expect(from(mentions(...["Andermatt", "Oberalppass"].map(named)))).toBe("Oberalppass");
    expect(from({ locales: [{ ...locale, title: "Andermatt >> Oberalppass" }] })).toBe("Andermatt");
    // A dash counts before the values, a compass direction too: Andermatt lies west of Oberalppass.
    expect(from({ locales: [{ ...locale, title: "Andermatt - Oberalppass" }] })).toBe("Andermatt");
    expect(from({ locales: [{ ...locale, title: "Traversée W → E" }] })).toBe("Andermatt");
    // Its ends lie across this one, so the description comes first.
    const across = { locales: [{ ...locale, title: "Traversée S → N" }] };
    expect(from(across)).toBe("Andermatt");
    expect(from({ ...across, ...mentions(...["Oberalppass", "Andermatt"].map(named)) })).toBe("Oberalppass");
    // One in the prefix is for both directions where the title gives one.
    const prefixed = (title: string) => [{ ...locale, title, title_prefix: "Haute Route Andermatt - Oberalppass" }];
    expect(from({ locales: prefixed("par les sentiers") })).toBe("Andermatt");
    expect(from({ locales: prefixed("Sens E → W") })).toBe("Oberalppass");
    expect(from({ ...unclear, ...mentions(start, end) })).toBe(start?.locales[0]?.title);
    expect(from({ ...unclear, ...mentions(end, start) })).toBe(end?.locales[0]?.title);

    function named(name: string) {
      return [start, end].find((waypoint) => waypoint?.locales[0]?.title.startsWith(name));
    }
  });

  it("estimates the order by distance without a line: Six Madun before Martschalstock, which lies toward Andermatt", () => {
    const [traverse] = tours(mapRoute(skiTraverse, NO_NAMES, AS_OF));
    expect(traverse?.waypointOrder?.method).toBe("distance");
    const names = new Map(
      [...(traverse?.accessPoints ?? []), ...(traverse?.points ?? [])].map((p) => [p.externalId, p.name]),
    );
    expect(traverse?.waypointOrder?.externalIds.map((id) => names.get(id))).toEqual([
      "Oberalppass",
      "Maighels Camona da  CAS",
      "Six Madun / Badus",
      "Martschalstock",
      "Andermatt",
    ]);
  });

  it("takes the outermost access points as a traverse's ends, not the first and last listed", () => {
    // Without a line; Camptocamp lists Frinvillier first and Biel last, with Solothurn between.
    const [traverse] = tours(mapRoute(traverseBetweenTowns, NO_NAMES, AS_OF));
    const names = new Map(
      [...(traverse?.accessPoints ?? []), ...(traverse?.points ?? [])].map((p) => [p.externalId, p.name]),
    );
    expect(traverse?.waypointOrder?.externalIds.map((id) => names.get(id))).toEqual([
      "Solothurn",
      "Hasenmatt",
      "Plagne",
      "Frinviller",
      "Biel",
    ]);
  });

  it("prefers the access points a title names as a traverse's ends", () => {
    const [locale] = traverseBetweenTowns.locales;
    const endsOf = (title: string) => {
      const locales = [{ ...locale, title }];
      const [tour] = tours(mapRoute({ ...traverseBetweenTowns, locales }, NO_NAMES, AS_OF));
      const order = tour?.waypointOrder?.externalIds ?? [];
      return [order[0], order.at(-1)].map((id) => tour?.accessPoints.find((end) => end.externalId === id)?.name);
    };
    expect(endsOf("Traversée")).toEqual(["Solothurn", "Biel"]);
    expect(endsOf("Traversée Solothurn - Plagne - Frinviller")).toEqual(["Solothurn", "Frinviller"]);
  });

  it("starts and ends where a title with dashes does, also when one end isn't a waypoint", () => {
    const endsOf = (route: unknown) => {
      const [tour] = tours(mapRoute(route, NO_NAMES, AS_OF));
      const names = new Map(tour?.accessPoints.map(({ externalId, name }) => [externalId, name]));
      const order = tour?.waypointOrder?.externalIds ?? [];
      return [names.get(order[0] ?? ""), names.get(order.at(-1) ?? "")];
    };
    // «Bivio - Casaccia - Soglio - Juf»: Juf isn't a waypoint, Juppa below it is.
    expect(endsOf(traverseOverDuana)).toEqual(["Bivio", expect.stringMatching(/^Juppa/)]);
    // «Val d'Agnel - Val Mulix - Preda», 500 m more down than up: only the Julier pass is that much above Preda.
    expect(endsOf(traverseToPreda)).toEqual([expect.stringMatching(/^Julierpass/), "Preda"]);
  });

  it("goes the way of a title that names only the end, past the summits it strings together", () => {
    // «Traversée Plaine Morte >> Wildstrubel >> Grossstrubel >> Lenk»: Plaine Morte isn't a waypoint.
    const [traverse] = tours(mapRoute(traverseToLenk, NO_NAMES, AS_OF));
    const names = new Map(
      [...(traverse?.accessPoints ?? []), ...(traverse?.points ?? [])].map((p) => [p.externalId, p.name.trim()]),
    );
    expect(traverse?.waypointOrder?.externalIds.map((id) => names.get(id))).toEqual([
      "Montana",
      "Iffigenalp",
      "Wildstrubelhütte",
      "Wildstrubel",
      "Grossstrubel",
      "Lenk",
    ]);
  });

  it("passes the route's line on with its elevations, a missing one (0) filled from its neighbors", () => {
    const line = (coordinates: number[][]) => {
      const raw = { ...skiTour, geometry: { geom_detail: JSON.stringify({ type: "LineString", coordinates }) } };
      return tours(mapRoute(raw, NO_NAMES, AS_OF))[0]?.line?.map(
        (vertex) => vertex.elevationM && Math.round(vertex.elevationM),
      );
    };
    expect(
      line([
        [833_000, 5_862_000, 1000],
        [833_000, 5_862_500, 0],
        [833_000, 5_863_000, 1200],
      ]),
    ).toEqual([1000, 1100, 1200]);
    expect(
      line([
        [833_000, 5_862_000],
        [833_000, 5_862_500],
      ]),
    ).toEqual([null, null]);
    // As on a tour of the Wildstrubel's: none of the elevations is used, so none becomes the highest place.
    expect(
      line([
        [833_000, 5_862_000, 1000],
        [833_000, 5_862_500, 32_768],
        [833_000, 5_863_000, 1200],
      ]),
    ).toEqual([null, null, null]);
    expect(tours(mapRoute(skiTour, NO_NAMES, AS_OF))[0]?.line).toBeNull();
  });

  it("estimates the order of a route whose line can't be read", () => {
    const broken = { ...hike, geometry: { ...hike.geometry, geom_detail: "not json" } };
    expect(tours(mapRoute(broken, NO_NAMES, AS_OF))[0]?.waypointOrder?.method).toBe("distance");
  });

  it("lists a ski tour without a grade", () => {
    const [tour] = tours(mapRoute(skiWithoutGrade, NO_NAMES, AS_OF));
    expect(tour?.grade).toBeNull();
  });

  describe("where a route without enough access points starts and ends", () => {
    const LINE = [
      [833_000, 5_862_000, 1000],
      [835_000, 5_864_000, 1600],
    ];
    const without = (route: typeof skiTour, type: string, coordinates?: number[][]) => ({
      ...route,
      associations: { waypoints: route.associations.waypoints.filter((waypoint) => waypoint.waypoint_type !== type) },
      geometry: coordinates ? { geom_detail: JSON.stringify({ type: "LineString", coordinates }) } : null,
    });
    const endsOf = (route: unknown) => tours(mapRoute(route, NO_NAMES, AS_OF))[0]?.accessPoints ?? [];

    it("takes the lower end of a round trip's line, whichever way it is drawn", () => {
      expect(endsOf(without(skiTour, "access", LINE))).toMatchObject([{ name: "Start", elevationM: 1000 }]);
      expect(endsOf(without(skiTour, "access", LINE.toReversed()))).toMatchObject([{ elevationM: 1000 }]);
    });

    it("leaves the start open without a line, hut or crag", () => {
      expect(endsOf(noAccessPoint)).toEqual([]);
    });

    it("ends a traverse at its hut, which stays a waypoint: Arosa to Ramozhütte", () => {
      const [tour] = tours(mapRoute(traverseToHut, NO_NAMES, AS_OF));
      expect(tour?.accessPoints).toHaveLength(2);
      const hut = tour?.points.find((point) => point.kind === "hut");
      expect(tour?.accessPoints.map((point) => point.externalId)).toContain(hut?.externalId);
      expect(new Set(tour?.waypointOrder?.externalIds).size).toBe(tour?.waypointOrder?.externalIds.length);
    });

    it("has one end when a traverse's line comes back to the summit it started at", () => {
      const summit = skiTour.associations.waypoints.find((waypoint) => waypoint.waypoint_type === "summit");
      const { coordinates } = JSON.parse(summit?.geometry.geom ?? "") as { coordinates: number[] };
      const loop = without({ ...skiTour, route_types: ["traverse"] }, "access", [coordinates, ...LINE, coordinates]);
      expect(endsOf(loop).map((end) => end.externalId)).toEqual([String(summit?.document_id)]);
    });

    it("tells a loop listed as a traverse from a tour whose line only comes back", () => {
      const listed = without({ ...skiTour, route_types: ["traverse"] }, "access", [...LINE, ...LINE.slice(0, 1)]);
      const stated = (up: number | null, down: number | null) => {
        const [tour] = tours(mapRoute({ ...listed, height_diff_up: up, height_diff_down: down }, NO_NAMES, AS_OF));
        return [tour?.routeType, tour?.accessPoints.map(({ name }) => name)];
      };
      // The Fronalpstock and the Chlingenstock from Stoos.
      expect(stated(994, 994)).toEqual(["round-trip", ["Start"]]);
      expect(stated(null, null)).toEqual(["round-trip", ["Start"]]);
      // The Ferdenrothorn, down to Leukerbad: the line doesn't show the end.
      expect(stated(1230, 2490)).toEqual(["traverse", ["Start"]]);
    });

    it("makes a round trip of a traverse only described as a loop", () => {
      const described = { ...skiTour, route_types: ["traverse"], returns: true };
      const typeOf = (route: object) => tours(mapRoute({ ...described, ...route }, NO_NAMES, AS_OF))[0]?.routeType;
      expect(typeOf({})).toBe("round-trip");
      // Records stored before the import read this from the text.
      expect(typeOf({ returns: undefined })).toBe("traverse");
      expect(typeOf({ height_diff_down: 1300 })).toBe("traverse");
      expect(typeOf({ height_diff_up: null, height_diff_down: null })).toBe("traverse");
      const waypoints = (type: string) => {
        const [first] = skiTour.associations.waypoints;
        const other = { ...first, document_id: 1, waypoint_type: type };
        return { associations: { waypoints: [...skiTour.associations.waypoints, other] } };
      };
      expect(typeOf(waypoints("hut"))).toBe("traverse");
      expect(typeOf(waypoints("access"))).toBe("traverse");
      const line = (coordinates: number[][]) => ({
        geometry: { geom_detail: JSON.stringify({ type: "LineString", coordinates }) },
      });
      expect(typeOf(line([...LINE, ...LINE.slice(0, 1)]))).toBe("round-trip");
      expect(typeOf(line(LINE))).toBe("traverse");
    });

    it("knows neither end of a traverse whose line is only a click on the map: the Maisander", () => {
      const click = [
        [833_000, 5_862_000, 1000],
        [833_002, 5_862_003, 1000],
      ];
      expect(endsOf(without({ ...skiTour, route_types: ["traverse"] }, "access", click))).toEqual([]);
    });

    it("starts a climb at the crag Camptocamp names, but no hike", () => {
      const [access] = rockClimb.associations.waypoints;
      const crag = { ...access, document_id: 1, waypoint_type: "climbing_outdoor" };
      const climb = { ...rockClimb, geometry: null, associations: { waypoints: [crag] } };
      expect(endsOf(climb).map((point) => point.externalId)).toEqual(["1"]);
      expect(endsOf({ ...climb, activities: ["hiking"] })).toEqual([]);
    });
  });

  it.each([
    ["hiking", hike, { scale: "sac-hiking", label: "T5", original: "T5" }],
    ["via_ferrata", viaFerrata, { scale: "via-ferrata", label: "K4", original: "K4" }],
    ["mountaineering", alpineTour, { scale: "sac-alpine", label: "WS", original: "PD" }],
    ["rock_climbing", rockClimb, { scale: "french-rock", label: "6c+", original: "6c+" }],
    ["ice_climbing", iceClimb, { scale: "wi-ice", label: "WI4+", original: "4+" }],
  ])("maps a %s route with its own grade", (activity, route, grade) => {
    const [tour, ...rest] = tours(mapRoute(route, NO_NAMES, AS_OF));
    expect(rest).toEqual([]);
    expect(tour?.activity).toBe(activity);
    expect(tour?.grade).toMatchObject({ value: grade, method: "parsed" });
  });

  it("makes one alpine tour of a mountain climbing route that is also a snow and ice route", () => {
    expect(alpineTour.activities).toEqual(["snow_ice_mixed", "mountain_climbing"]);
    expect(tours(mapRoute(alpineTour, NO_NAMES, AS_OF)).map((tour) => tour.activity)).toEqual(["mountaineering"]);
  });

  it("reads each tour's grade from its own field", () => {
    const route = { ...skiTour, activities: ["skitouring", "hiking"], hiking_rating: "T2" };
    const [ski, hiking] = tours(mapRoute(route, NO_NAMES, AS_OF));
    expect(ski?.grade?.value.scale).toBe("sac-ski");
    expect(hiking?.grade?.value).toMatchObject({ scale: "sac-hiking", label: "T2" });
  });

  it("maps a mountain bike tour with its downhill grade", () => {
    const [tour] = tours(mapRoute(mountainBike, NO_NAMES, AS_OF));
    expect(tour?.activity).toBe("mountain_biking");
    expect(tour?.grade?.value).toEqual({ scale: "mtb-descent", label: "S3", original: "V4", rank: 4 });
  });

  it("lists a tour without a grade when its field is empty or unknown", () => {
    const [empty] = tours(mapRoute({ ...hike, hiking_rating: "" }, NO_NAMES, AS_OF));
    expect(empty?.grade).toBeNull();
    const [unknown] = tours(mapRoute({ ...hike, hiking_rating: "T9" }, NO_NAMES, AS_OF));
    expect(unknown?.grade).toBeNull();
  });

  it("excludes a route with none of the imported activities", () => {
    expect(mapRoute({ ...skiTour, activities: ["paragliding", "slacklining"] }, NO_NAMES, AS_OF)).toEqual({
      ok: false,
      reason: "no-tour-activity",
    });
  });

  it("excludes an entry that is only the walk to a crag", () => {
    const titled = (title: string) => ({ ...hike, locales: hike.locales.map((locale) => ({ ...locale, title })) });
    for (const title of ["Accès pédestre", "Accès Pédestre", "Secteur central : Accès pédestre"]) {
      expect(mapRoute(titled(title), NO_NAMES, AS_OF)).toEqual({ ok: false, reason: "access-walk" });
    }
    expect(mapRoute(titled("Sentier pédestre"), NO_NAMES, AS_OF).ok).toBe(true);
  });

  it("gives the page of a described walk with its crags", () => {
    const [waypoint] = hike.associations.waypoints;
    const walk = {
      ...hike,
      described: true,
      locales: [{ lang: "fr", title: "Accès pédestre" }],
      associations: { waypoints: [{ ...waypoint, document_id: 7, waypoint_type: "climbing_outdoor" }] },
    };
    const approach = { url: `https://www.camptocamp.org/routes/${hike.document_id}/fr`, crags: ["7"] };
    expect(mapRoute(walk, NO_NAMES, AS_OF)).toEqual({ ok: false, reason: "access-walk", approach });
    expect(mapRoute({ ...walk, described: false }, NO_NAMES, AS_OF)).not.toHaveProperty("approach");
    expect(mapRoute({ ...walk, associations: { waypoints: [] } }, NO_NAMES, AS_OF)).not.toHaveProperty("approach");
  });

  it("leaves the descent unknown when Camptocamp leaves it empty", () => {
    const [tour] = tours(mapRoute({ ...skiTour, height_diff_down: null }, NO_NAMES, AS_OF));
    expect(tour).toMatchObject({ ascentM: 1250, descentM: null });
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
    const [tour] = tours(mapRoute(route, NO_NAMES, AS_OF));
    expect(tour).toMatchObject({ title: "Passage par le lac Retaud", highestPointM: null, aspects: [], grade: null });
    expect(tour?.accessPoints.map((point) => point.name)).toEqual([""]);
  });

  it("keeps an ice climb's waterfall and a rock climb's crag as weather points", () => {
    const [ice] = tours(mapRoute(iceClimb, NO_NAMES, AS_OF));
    expect(ice?.points.map((point) => [point.kind, point.externalId])).toEqual([["waterfall", "258975"]]);

    const [access] = rockClimb.associations.waypoints;
    const crag = { ...access, document_id: 1, waypoint_type: "climbing_outdoor", elevation: 1900 };
    const [rock] = tours(mapRoute({ ...rockClimb, associations: { waypoints: [access, crag] } }, NO_NAMES, AS_OF));
    expect(rock?.points.map((point) => [point.kind, point.externalId, point.elevationM])).toEqual([
      ["crag", "1", 1900],
    ]);
  });

  it("ignores access points without coordinates", () => {
    // Without Oberalppass, the traverse has only one usable end left.
    const OBERALPPASS = 108245;
    const waypoints = skiTraverse.associations.waypoints.map((waypoint) =>
      waypoint.document_id === OBERALPPASS ? { ...waypoint, geometry: null } : waypoint,
    );
    const [tour] = tours(mapRoute({ ...skiTraverse, associations: { waypoints } }, NO_NAMES, AS_OF));
    expect(tour?.accessPoints.map((point) => point.externalId)).not.toContain(String(OBERALPPASS));
    expect(tour?.accessPoints[0]?.name).toBe("Andermatt");
  });

  it("uses the elevation alone when no distance is known", () => {
    const waypoints = skiTour.associations.waypoints.filter((waypoint) => waypoint.waypoint_type === "access");
    const [tour] = tours(mapRoute({ ...skiTour, associations: { waypoints } }, NO_NAMES, AS_OF));
    expect(tour?.horizontalKm).toBeNull();
  });

  it("leaves ascent and descent unknown without an ascent", () => {
    for (const heightDiffUp of [null, 0]) {
      const [tour] = tours(
        mapRoute({ ...skiTour, height_diff_up: heightDiffUp, height_diff_down: null }, NO_NAMES, AS_OF),
      );
      expect(tour).toMatchObject({ ascentM: null, descentM: null });
    }
  });

  it("counts a route that can also be done as a round trip as a round trip", () => {
    const route = { ...skiTraverse, route_types: ["return_same_way", "traverse"] };
    expect(tours(mapRoute(route, NO_NAMES, AS_OF))[0]?.routeType).toBe("round-trip");
  });

  it("assumes a round trip when Camptocamp gives no route type", () => {
    for (const routeTypes of [null, []]) {
      expect(tours(mapRoute({ ...skiTour, route_types: routeTypes }, NO_NAMES, AS_OF))[0]?.routeType).toBe(
        "round-trip",
      );
    }
  });

  it("makes a traverse of a route without a type if its ascent and descent lead to another access point", () => {
    const [first] = skiTour.associations.waypoints;
    const typeOf = (
      up: number | null,
      down: number | null,
      elevations: number[],
      { top = 1689, routeTypes = [] as string[] } = {},
    ) => {
      const waypoints = elevations.map((elevation, id) => ({
        ...first,
        document_id: id + 1,
        waypoint_type: "access",
        elevation,
      }));
      const values = { height_diff_up: up, height_diff_down: down, elevation_max: top };
      const raw = { ...skiTour, route_types: routeTypes, ...values };
      return tours(mapRoute({ ...raw, associations: { waypoints } }, NO_NAMES, AS_OF))[0]?.routeType;
    };
    // Motto d'Arbino, from Bellinzona to Carena.
    expect(typeOf(1500, 750, [950, 240])).toBe("traverse");
    expect(typeOf(1500, 750, [950, 240], { routeTypes: ["loop"] })).toBe("round-trip");
    expect(typeOf(1500, 1500, [950, 240])).toBe("round-trip");
    expect(typeOf(1500, null, [950, 240])).toBe("round-trip");
    expect(typeOf(1500, 750, [240])).toBe("round-trip");
    // Berneuse: up from Yvorne or from Luan, and down by lift.
    expect(typeOf(1600, 14, [450, 1230], { top: 2045 })).toBe("round-trip");
    // Monte Rosa hut, from the lift: from Breuil the ascent doesn't reach the top.
    expect(typeOf(583, 1000, [1605, 2000], { top: 3317 })).toBe("round-trip");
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
    expect(mapRoute(route, NO_NAMES, AS_OF)).toEqual({ ok: false, reason: "invalid" });
  });
});
