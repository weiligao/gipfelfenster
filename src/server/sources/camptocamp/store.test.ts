import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route1190193 from "@/lib/sources/camptocamp/fixtures/route-1190193.json";
import route1288231 from "@/lib/sources/camptocamp/fixtures/route-1288231.json";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route1717732 from "@/lib/sources/camptocamp/fixtures/route-1717732.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import type { Stop } from "@/lib/sources/gtfs/stops";
import type { ImportedLeg } from "@/lib/tours/imported";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { setMeta } from "@/server/db/meta";
import { writePlaces } from "@/server/tours/store";
import { trailheadStops } from "@/server/travel/store";
import { activeRecords, recordVersions, replaceStops, saveRecord, withdrawRecords, writeDayTours } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

// An in-memory Postgres with PostGIS (PGlite), migrated with the committed migrations.
let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
}, 60_000);

afterAll(async () => {
  await client.close();
});

const T1 = new Date("2026-12-14T03:00:00Z");
const T2 = new Date("2026-12-21T03:00:00Z");
const T3 = new Date("2026-12-28T03:00:00Z");

// Stops a few hundred meters from the fixtures' access points, and one far away.
const STOPS: Stop[] = [
  { id: "8501001", name: "Gruebe", lon: 7.4854, lat: 46.5185 }, // 48889, ~270 m
  { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 }, // 157754 start, ~160 m
  { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 }, // 157754 end, ~170 m
  { id: "8501004", name: "Lauenen", lon: 7.3224, lat: 46.44 }, // 1190193, ~1.7 km
  { id: "8501005", name: "Les Diablerets far", lon: 7.155, lat: 46.38 }, // 1288231, ~3.2 km
];

const map = (raw: unknown) => mapRoute(raw, NO_NAMES, T1.toISOString());
const ROUTES = [route48889, route157754, route1190193, route1288231, route1717732];

async function legRows() {
  return db
    .select({ id: schema.legs.id, route: schema.legs.externalId, activity: schema.legs.activity })
    .from(schema.legs)
    .orderBy(asc(schema.legs.externalId), asc(schema.legs.activity));
}

/** Each leg's links to source records, with its activity. */
async function linkRows() {
  return queryRows<{ route: string; activity: string; url: string }>(
    db,
    sql`
    SELECT ll.external_id AS route, l.activity, ll.url FROM leg_links ll JOIN legs l ON l.id = ll.leg_id
    WHERE ll.source = 'camptocamp' AND ll.kind = 'route' ORDER BY ll.external_id, l.activity`,
  );
}

describe("Camptocamp store", () => {
  it("replaces the stops", async () => {
    await replaceStops(db, [...STOPS, { id: "8509999", name: "Gone", lon: 8, lat: 47 }], T1);
    await replaceStops(db, STOPS, T2);
    const rows = await db.select({ id: schema.stops.id }).from(schema.stops).orderBy(asc(schema.stops.id));
    expect(rows.map((row) => row.id)).toEqual(STOPS.map((stop) => stop.id));
    const [bern] = await queryRows<{ x: number; y: number; srid: number }>(
      db,
      sql`SELECT ST_X(position) AS x, ST_Y(position) AS y, ST_SRID(position) AS srid FROM stops WHERE id = '8501001'`,
    );
    expect(bern).toEqual({ x: 7.4854, y: 46.5185, srid: 4326 });
  });

  it("writes day tours with their nearest stops and one itinerary each", async () => {
    const coverage = await writeDayTours(db, ROUTES.map(map), T1);
    expect(coverage).toEqual({
      routes: 5,
      usable: 5,
      tours: { skitouring: 3, snowshoeing: 3 },
      excluded: {},
      lacking: { stop: 1, start: 1 },
      fromCrag: { starts: 0, links: 0 },
    });
    expect(await legRows()).toMatchObject([
      { route: "1190193", activity: "skitouring" },
      { route: "1190193", activity: "snowshoeing" },
      { route: "1288231", activity: "snowshoeing" },
      { route: "157754", activity: "skitouring" },
      { route: "1717732", activity: "snowshoeing" },
      { route: "48889", activity: "skitouring" },
    ]);
    // Each leg links its route's record.
    expect(await linkRows()).toEqual([
      { route: "1190193", activity: "skitouring", url: "https://www.camptocamp.org/routes/1190193/fr" },
      { route: "1190193", activity: "snowshoeing", url: "https://www.camptocamp.org/routes/1190193/fr" },
      { route: "1288231", activity: "snowshoeing", url: "https://www.camptocamp.org/routes/1288231/fr" },
      { route: "157754", activity: "skitouring", url: "https://www.camptocamp.org/routes/157754/fr" },
      { route: "1717732", activity: "snowshoeing", url: "https://www.camptocamp.org/routes/1717732/fr" },
      { route: "48889", activity: "skitouring", url: "https://www.camptocamp.org/routes/48889/de" },
    ]);

    const [gruebe] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "133654"));
    expect(gruebe).toMatchObject({ kind: "access-point", name: "Gruebe (Färmeltal)", stopId: "8501001" });
    expect(gruebe?.stopDistanceM).toBeGreaterThan(200);
    expect(gruebe?.stopDistanceM).toBeLessThan(350);
    const [diablerets] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "120384"));
    expect(diablerets).toMatchObject({ stopId: null, stopDistanceM: null });
    // Shown as the nearest one, too far to count.
    expect(diablerets?.nearestStopM).toBeGreaterThan(3000);

    const [leg] = await db.select().from(schema.legs).where(eq(schema.legs.externalId, "48889"));
    expect(leg).toMatchObject({
      title: expect.any(String),
      url: "https://www.camptocamp.org/routes/48889/de",
      routeType: "round-trip",
      gradeLabel: "WS+",
      gradeOriginal: "PD+",
      horizontalKmMethod: "calculated",
    });

    const traverseEnds = await queryRows<{ external_id: string }>(
      db,
      sql`
      SELECT n.external_id FROM leg_access_points lap
      JOIN legs l ON l.id = lap.leg_id JOIN nodes n ON n.id = lap.node_id
      WHERE l.external_id = '157754' ORDER BY n.external_id`,
    );
    expect(traverseEnds.map((row) => row.external_id)).toEqual(["108245", "108247"]);
    // Its summits and the hut on its way are weather points.
    const traversePoints = await queryRows<{ external_id: string; kind: string }>(
      db,
      sql`
      SELECT n.external_id, n.kind FROM leg_points lp
      JOIN legs l ON l.id = lp.leg_id JOIN nodes n ON n.id = lp.node_id
      WHERE l.external_id = '157754' AND l.activity = 'skitouring' ORDER BY n.external_id`,
    );
    expect(traversePoints).toEqual([
      { external_id: "120527", kind: "hut" },
      { external_id: "39570", kind: "summit" },
      { external_id: "39828", kind: "summit" },
    ]);
    // Summits get no stop.
    const [summit] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "39828"));
    expect(summit).toMatchObject({ kind: "summit", elevationM: 2928, stopId: null });

    const itineraries = await queryRows<{ legs: number; same_activity: boolean }>(
      db,
      sql`
      SELECT count(*)::int AS legs, bool_and(i.activity = l.activity) AS same_activity
      FROM itineraries i JOIN itinerary_legs il ON il.itinerary_id = i.id JOIN legs l ON l.id = il.leg_id`,
    );
    expect(itineraries[0]).toEqual({ legs: 6, same_activity: true });
  });

  it("stores the waypoint order as the nodes along the tour, and how it was found", async () => {
    // The traverse has no line: the order is the shortest way, from Oberalppass over the hut and both summits.
    const stored = await queryRows<{ external_id: string; method: string }>(
      db,
      sql`
      SELECT n.external_id, l.waypoint_order_method AS method FROM legs l
      CROSS JOIN LATERAL unnest(l.waypoint_order) WITH ORDINALITY AS o(node_id, i)
      JOIN nodes n ON n.id = o.node_id
      WHERE l.external_id = '157754' AND l.activity = 'skitouring' ORDER BY o.i`,
    );
    expect(stored.map((row) => row.external_id)).toEqual(["108245", "120527", "39828", "39570", "108247"]);
    expect(new Set(stored.map((row) => row.method))).toEqual(new Set(["distance"]));
  });

  it("keeps the next two stops within 1 km, nearest first, and computes their journeys", async () => {
    const north = (id: string, km: number) => ({ id, name: id, lon: 7.4854, lat: 46.5185 + km / 111.2 });
    // Gruebe's own is about 300 m from the start.
    await replaceStops(db, [...STOPS, north("8502003", -1.5), north("8502002", 0.7), north("8502001", 0.5)], T1);
    try {
      await writeDayTours(db, ROUTES.map(map), T1);
      const [gruebe] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "133654"));
      expect(gruebe).toMatchObject({ stopId: "8501001", nextStopIds: ["8502001", "8502002"] });
      expect(await trailheadStops(db, ["skitouring"])).toEqual(
        expect.arrayContaining(["8501001", "8502001", "8502002"]),
      );
      expect(await trailheadStops(db, ["skitouring"])).not.toContain("8502003");
    } finally {
      await replaceStops(db, STOPS, T2);
      await writeDayTours(db, ROUTES.map(map), T1);
    }
  });

  it("finds the stops of another source's places anew when the stops change", async () => {
    const mapping = map(route48889);
    const [tour] = mapping.ok ? mapping.tours : [];
    if (!tour) {
      throw new Error("the fixture isn't a tour");
    }
    const north = (id: string, km: number): Stop => ({ id, name: id, lon: 7.4854, lat: 46.5185 + km / 111.2 });
    const stopsOf = async () => {
      const [node] = await db.select().from(schema.nodes).where(eq(schema.nodes.source, "wanderland"));
      return [node?.stopId, node?.nextStopIds];
    };
    try {
      await replaceStops(db, [...STOPS, north("8502001", 0.4)], T1);
      const start = { ...tour.accessPoints[0], externalId: "start" } as ImportedLeg["accessPoints"][number];
      await writePlaces(db, "wanderland", [{ ...tour, source: "wanderland", accessPoints: [start], points: [] }], T1);
      expect(await stopsOf()).toEqual(["8501001", ["8502001"]]);
      // Both gone, and a new one.
      await replaceStops(db, [...STOPS.slice(1), north("8502002", 0.3)], T2);
      expect(await stopsOf()).toEqual(["8502002", []]);
    } finally {
      await db.delete(schema.nodes).where(eq(schema.nodes.source, "wanderland"));
      await replaceStops(db, STOPS, T3);
      await writeDayTours(db, ROUTES.map(map), T1);
    }
  });

  it("finds the stop at a place that only the official list has, never as a stop with travel times", async () => {
    // The access point of 1288231 is at (7.155, 46.352).
    const lift = { id: "8531443", name: "Isenau", lon: 7.155, lat: 46.352 };
    const untimedAt = async (km: number, elevationM: number | null) => {
      const official = { ...lift, lat: lift.lat + km / 111.2, elevationM };
      expect(await replaceStops(db, STOPS, T1, [official, { ...official, id: "8501001" }])).toBe(1);
      await writeDayTours(db, ROUTES.map(map), T1);
      const [diablerets] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "120384"));
      expect(diablerets).toMatchObject({ stopId: null });
      expect(diablerets?.nearestStopM).toBeGreaterThan(3000);
      return diablerets?.untimedStopId;
    };
    const [{ elevationM } = {}] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "120384"));
    const placeM = elevationM ?? Number.NaN;
    expect(await untimedAt(1.1, placeM + 200)).toBe(lift.id);
    expect(await untimedAt(1.1, null)).toBe(lift.id);
    expect(await untimedAt(1.1, placeM + 201)).toBeNull();
    expect(await untimedAt(0.3, placeM + 600)).toBe(lift.id);
    await replaceStops(db, STOPS, T2);
    await writeDayTours(db, ROUTES.map(map), T1);
  });

  it("leaves out a stop far below or above, unless it is right there: Jungu above St. Niklaus", async () => {
    const [{ elevationM } = {}] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "133654"));
    const placeM = elevationM ?? Number.NaN;
    /** The start of 48889 with its stop moved `km` away and `up` meters higher, and one 0.2 km farther at its height. */
    const stopsAt = async (km: number, up: number) => {
      const stop = (id: string, away: number, elevation: number) => ({
        ...{ id, name: id, lon: 7.4854, lat: 46.5162 + away / 111.2 },
        elevationM: elevation,
      });
      const near = [stop("8501001", km, placeM + up), stop("8502001", km + 0.2, placeM)];
      await replaceStops(db, [...STOPS.slice(1), ...near], T3, near);
      await writeDayTours(db, ROUTES.map(map), T1);
      const [node] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "133654"));
      return [node?.stopId, node?.nextStopIds];
    };
    try {
      expect(await stopsAt(0.7, -200)).toEqual(["8501001", ["8502001"]]);
      // Nor does the next one count: mostly it is across a valley.
      expect(await stopsAt(0.7, -201)).toEqual([null, []]);
      expect(await stopsAt(0.7, 201)).toEqual([null, []]);
      expect(await stopsAt(0.3, -400)).toEqual(["8501001", ["8502001"]]);
    } finally {
      await db.delete(schema.stops);
      await replaceStops(db, STOPS, T2);
      await writeDayTours(db, ROUTES.map(map), T1);
    }
  });

  it("keeps IDs of tours still there and removes the rest on the next run", async () => {
    const before = await legRows();
    await writeDayTours(db, [route48889, route1190193].map(map), T2);
    const after = await legRows();
    expect(after.map((row) => row.route)).toEqual(["1190193", "1190193", "48889"]);
    expect(after.map((row) => row.id)).toEqual(
      before.filter((row) => ["1190193", "48889"].includes(row.route)).map((row) => row.id),
    );
    // Rewritten once per leg kept; the removed leg's link went with it.
    expect((await linkRows()).map((row) => row.route)).toEqual(["1190193", "1190193", "48889"]);
    const counts = await queryRows<{ itineraries: number; access_points: number }>(
      db,
      sql`
      SELECT (SELECT count(*)::int FROM itineraries) AS itineraries,
        (SELECT count(*)::int FROM nodes WHERE kind = 'access-point') AS access_points`,
    );
    expect(counts[0]).toEqual({ itineraries: 3, access_points: 2 });
    // The traverse's summits went with it.
    expect(await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "39828"))).toEqual([]);
  });

  it("keeps a tour whose stop is gone, without the stop", async () => {
    await replaceStops(
      db,
      STOPS.filter((stop) => stop.id !== "8501004"),
      T3,
    );
    const coverage = await writeDayTours(db, [route48889, route1190193].map(map), T3);
    expect(coverage.lacking).toEqual({ stop: 1 });
    expect((await legRows()).map((row) => row.route)).toEqual(["1190193", "1190193", "48889"]);
  });

  it("leaves out another start of a round trip that is an inn far above its stop", async () => {
    // Like Niwen (route 222315): from the village, or from the inn far above it.
    const inn = {
      externalId: "inn",
      name: "Inn",
      elevationM: 1900,
      position: { lon: 7.4854, lat: 46.505 }, // 1.5 km from Gruebe's stop
      placeKind: "hut" as const,
    };
    const mapping = map(route48889);
    const [tour] = mapping.ok ? mapping.tours : [];
    if (!mapping.ok || !tour) {
      throw new Error("the fixture isn't a tour");
    }
    const ends = async (accessPoints: ImportedLeg["accessPoints"]) => {
      await replaceStops(
        db,
        STOPS,
        T3,
        STOPS.map((stop) => ({ ...stop, elevationM: 1300 })),
      );
      await writeDayTours(db, [{ ...mapping, tours: [{ ...tour, accessPoints }] }], T3);
      const rows = await queryRows<{ name: string }>(
        db,
        sql`SELECT n.name FROM leg_access_points lap JOIN nodes n ON n.id = lap.node_id ORDER BY n.name`,
      );
      return rows.map(({ name }) => name);
    };
    expect(await ends([...tour.accessPoints, inn])).toEqual(["Gruebe (Färmeltal)"]);
    // Kept when it is the only one.
    expect(await ends([inn])).toEqual(["Inn"]);
  });

  it("stores, lists and withdraws route records", async () => {
    await saveRecord(db, "route", { id: 1, version: 3, payload: { document_id: 1 }, fetchedAt: T1 });
    await saveRecord(db, "route", { id: 2, version: 1, payload: { document_id: 2 }, fetchedAt: T1 });
    await withdrawRecords(db, "route", [2], T2);
    expect(await recordVersions(db, "route")).toEqual(
      new Map([
        [1, { version: 3, withdrawn: false }],
        [2, { version: 1, withdrawn: true }],
      ]),
    );
    expect(await activeRecords(db, "route")).toEqual([{ payload: { document_id: 1 }, fetchedAt: T1 }]);

    // Crags are kept apart.
    await saveRecord(db, "crag", { id: 1, version: 9, payload: { document_id: 1, crag: true }, fetchedAt: T1 });
    expect(await recordVersions(db, "crag")).toEqual(new Map([[1, { version: 9, withdrawn: false }]]));
    expect((await recordVersions(db, "route")).get(1)).toEqual({ version: 3, withdrawn: false });
    expect(await activeRecords(db, "crag")).toHaveLength(1);

    // Fetched again: a new version, no longer withdrawn.
    await saveRecord(db, "route", { id: 2, version: 2, payload: { document_id: 2, v: 2 }, fetchedAt: T2 });
    expect((await recordVersions(db, "route")).get(2)).toEqual({ version: 2, withdrawn: false });
  });

  it("sets meta values", async () => {
    await setMeta(db, "tours", { routes: 1 }, T1);
    await setMeta(db, "tours", { routes: 2 }, T2);
    expect(await db.select().from(schema.meta)).toEqual([{ key: "tours", value: { routes: 2 }, updatedAt: T2 }]);
  });
  it("stores values Camptocamp leaves out as null", async () => {
    await replaceStops(db, STOPS, T3);
    const sparse = {
      ...route48889,
      document_id: 99,
      height_diff_up: null,
      height_diff_down: null,
      labande_global_rating: null,
      route_length: null,
      elevation_max: null,
    };
    const coverage = await writeDayTours(db, [map(sparse)], T3);
    expect(coverage.usable).toBe(1);
    const [leg] = await db.select().from(schema.legs).where(eq(schema.legs.externalId, "99"));
    expect(leg).toMatchObject({
      ascentM: null,
      descentM: null,
      gradeLabel: null,
      gradeRank: null,
    });
  });

  it("stores each leg's line simplified, says whether it has elevations, and replaces it on the next import", async () => {
    await replaceStops(db, STOPS, T3);
    /** Route 48889 with a line of these vertices (Web Mercator meters, elevation where given). */
    const withLine = (coordinates: number[][] | null) => ({
      ...route48889,
      geometry: { geom_detail: coordinates && JSON.stringify({ type: "LineString", coordinates }) },
    });
    const lines = () =>
      queryRows<{ source: string; vertices: number; first: number; last: number; has_elevation: boolean }>(
        db,
        sql`SELECT source, ST_NPoints(line) AS vertices, ST_Z(ST_StartPoint(line)) AS first,
              ST_Z(ST_EndPoint(line)) AS last, has_elevation FROM leg_lines`,
      );
    const [x, y] = [833_000, 5_862_000];

    // The second vertex lies on the way between its neighbors.
    const climb = [
      [x, y, 1000],
      [x, y + 500, 1100],
      [x, y + 1000, 1200],
      [x + 1000, y + 1000, 1500],
    ];
    await writeDayTours(db, [map(withLine(climb))], T3);
    expect(await lines()).toEqual([
      { source: "camptocamp", vertices: 3, first: 1000, last: 1500, has_elevation: true },
    ]);

    await writeDayTours(db, [map(withLine(climb.map((vertex) => vertex.slice(0, 2))))], T3);
    expect(await lines()).toEqual([{ source: "camptocamp", vertices: 3, first: 0, last: 0, has_elevation: false }]);

    await writeDayTours(db, [map(withLine(null))], T3);
    expect(await lines()).toEqual([]);
  });
});
