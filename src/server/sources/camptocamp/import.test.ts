import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import crag277387 from "@/lib/sources/camptocamp/fixtures/crag-277387.json";
import climb from "@/lib/sources/camptocamp/fixtures/route-1562829.json";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import * as schema from "@/server/db/schema";
import type { CamptocampClient } from "./client";
import { runCamptocampImport } from "./import";
import { queryRows, type Db } from "@/server/db/query";
import { NamedPlaces } from "@/lib/tours/named-places";

let pglite: PGlite;
let db: Db;

beforeAll(async () => {
  pglite = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const instance = drizzle(pglite, { schema });
  await migrate(instance, { migrationsFolder: "drizzle" });
  db = instance;
}, 60_000);

afterAll(async () => {
  await pglite.close();
});

const STOPS_CSV = `stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station,platform_code,original_stop_id,didok
"P1","Gruebe","46.5185","7.4854","1","","","","8501001"
"P2","Oberalppass","46.6621","8.6701","1","","","","8501002"
"P3","Andermatt","46.6385","8.5934","1","","","","8501003"
`;

// As Camptocamp sends them, with outings and authors that must not be stored.
const withPersonalData = (route: object, version: number) => ({
  ...route,
  version,
  associations: {
    ...(route as { associations: object }).associations,
    recent_outings: { documents: [{ document_id: 9, author: { name: "Example User", user_id: 42 } }] },
  },
});

function fakeClient(versions: Record<number, number>, routes: Record<number, unknown>): CamptocampClient {
  return {
    listRoutes: vi.fn(async (activity) =>
      activity === "skitouring" ? new Map(Object.entries(versions).map(([id, v]) => [Number(id), v])) : new Map(),
    ),
    getRoute: vi.fn(async (id: number) => {
      const route = routes[id];
      if (route instanceof Error) {
        throw route;
      }
      return route ?? null;
    }),
    getRouteTexts: vi.fn(async () => null),
    listRouteOutings: vi.fn(async () => []),
    listOutings: vi.fn(async () => []),
    getOuting: vi.fn(async () => null),
    listHuts: vi.fn(async () => []),
    getWaypoint: vi.fn(async () => null),
  };
}

const clock = (iso: string) => () => new Date(iso);

// The locality directory's header and one row; every MeteoSwiss page exists.
const SOURCES = {
  stopsCsv: STOPS_CSV,
  officialStopsCsv: [
    "Name,Nummer,Transportunternehmen_Nummer,Betriebspunkttyp_Bezeichnung,Verkehrsmittel_Bezeichnung,E,N,H",
    '"Zweisimmen, Sparenmoos",8510414,1,Haltestelle,Bus,2592361,1155523,1200',
  ].join("\n"),
  localitiesCsv: [
    "Ortschaftsname;PLZ4;Zusatzziffer;ZIP_ID;Gemeindename;BFS-Nr;Kantonskürzel;Adressenanteil;E;N;Sprache;Validity",
    "Andermatt;6490;00;3522;Andermatt;1202;UR;100 %;8.5963;46.6355;de;2008-07-01",
  ].join("\n"),
  forecastPointsCsv: [
    "point_id;point_type_id;station_abbr;postal_code;point_name;point_type_de;point_type_fr;point_type_it;point_type_en;point_height_masl;point_coordinates_lv95_east;point_coordinates_lv95_north;point_coordinates_wgs84_lat;point_coordinates_wgs84_lon",
    "781;3;;;Six Madun;Point of Interest;Point of Interest;Point of Interest;Point of Interest;2928.0;2693824.0;1164205.0;46.622506;8.663675",
  ].join("\r\n"),
  checkForecastPage: () => Promise.resolve(true),
  places: new NamedPlaces([]),
};

describe("runCamptocampImport", () => {
  it("imports stops and routes, skips what failed, and reports coverage", async () => {
    const client = fakeClient(
      { 48889: 5, 157754: 2, 777: 1, 888: 1 },
      {
        48889: withPersonalData(route48889, 5),
        157754: withPersonalData(route157754, 2),
        777: new Error("GET /routes/777?cook=de: 503 after 3 attempts"),
        // 888 is gone (404)
      },
    );
    const log = vi.fn();
    const result = await runCamptocampImport({
      db,
      client,
      ...SOURCES,
      full: false,
      now: clock("2026-12-14T03:00:00Z"),
      log,
    });
    expect(result).toEqual({
      importedAt: "2026-12-14T03:00:00.000Z",
      full: false,
      stops: 3,
      untimedStops: 1,
      listed: 4,
      fetched: 2,
      cragsFetched: 0,
      failed: [777],
      withdrawn: 1,
      coverage: {
        routes: 2,
        usable: 2,
        tours: { skitouring: 2 },
        excluded: {},
        lacking: {},
        fromCrag: { starts: 0, links: 0 },
      },
      withHutAbroad: 0,
      // Six Madun has its own page; Gruebe, Oberalppass and Andermatt are all nearest to
      // Andermatt here; the other summits and the hut get none. Two pages checked.
      forecastPages: { waypoints: 7, ownPages: 1, checked: 2, found: 2 },
    });
    expect(log).toHaveBeenCalledWith("Route 777: GET /routes/777?cook=de: 503 after 3 attempts");
    expect(vi.mocked(client.listRoutes).mock.calls.map(([activity]) => activity)).toEqual([
      "skitouring",
      "snowshoeing",
      "hiking",
      "via_ferrata",
      "mountain_climbing",
      "snow_ice_mixed",
      "rock_climbing",
      "ice_climbing",
      "mountain_biking",
    ]);

    const stored = await queryRows<{ payload: string }>(db, sql`SELECT payload::text AS payload FROM source_records`);
    expect(stored).toHaveLength(2);
    expect(stored.map((row) => row.payload).join()).not.toMatch(/Example|author|user_id|outing/);
    const meta = await db.select().from(schema.meta);
    expect(meta[0]?.value).toMatchObject({ listed: 4, failed: [777] });
  });

  it("fetches only what changed next time, and everything in a full run", async () => {
    const routes = { 48889: route48889, 157754: route157754, 777: { ...route48889, document_id: 777 } };
    const client = fakeClient({ 48889: 6, 157754: 2, 777: 1 }, routes);
    const next = await runCamptocampImport({
      db,
      client,
      ...SOURCES,
      full: false,
      now: clock("2026-12-21T03:00:00Z"),
    });
    // 48889 changed and 777 failed last time; 157754 is unchanged; 888 stays withdrawn.
    expect(vi.mocked(client.getRoute).mock.calls.map(([id]) => id)).toEqual([777, 48889]);
    expect(next).toMatchObject({ fetched: 2, failed: [], withdrawn: 0 });

    const fullClient = fakeClient({ 48889: 6, 157754: 2 }, routes);
    const full = await runCamptocampImport({
      db,
      client: fullClient,
      ...SOURCES,
      full: true,
      now: clock("2026-12-28T03:00:00Z"),
    });
    expect(vi.mocked(fullClient.getRoute).mock.calls.map(([id]) => id)).toEqual([48889, 157754]);
    expect(full).toMatchObject({ fetched: 2, withdrawn: 1, coverage: { routes: 2, usable: 2 } });
  });

  it("stops when Camptocamp keeps failing", async () => {
    const ids = Array.from({ length: 25 }, (_, i) => 1000 + i);
    const client = fakeClient(
      Object.fromEntries(ids.map((id) => [id, 1])),
      Object.fromEntries(ids.map((id) => [id, new Error("down")])),
    );
    await expect(
      runCamptocampImport({ db, client, ...SOURCES, full: false, now: clock("2027-01-04T03:00:00Z") }),
    ).rejects.toThrow("20 routes in a row failed");
    expect(client.getRoute).toHaveBeenCalledTimes(20);
  });

  it("withdraws nothing when the list lost many routes, unless allowed", async () => {
    // The routes stored by now are still listed, plus 100 new ones.
    const stored = await queryRows<{ id: number }>(
      db,
      sql`SELECT external_id::int AS id FROM source_records WHERE withdrawn_at IS NULL`,
    );
    const ids = Array.from({ length: 100 }, (_, i) => 3000 + i);
    const all = [...stored.map(({ id }) => id), ...ids];
    await runCamptocampImport({
      db,
      client: fakeClient(
        Object.fromEntries(all.map((id) => [id, 1])),
        Object.fromEntries(ids.map((id) => [id, { ...route48889, document_id: id }])),
      ),
      ...SOURCES,
      full: false,
      now: clock("2027-01-11T03:00:00Z"),
    });

    // Then the list comes back without those 100 (more than 50 and more than 5 %).
    const short = fakeClient(Object.fromEntries(stored.map(({ id }) => [id, 1])), {});
    const run = (allowWithdraw: boolean) =>
      runCamptocampImport({
        db,
        client: short,
        ...SOURCES,
        full: false,
        allowWithdraw,
        now: clock("2027-01-18T03:00:00Z"),
      });
    await expect(run(false)).rejects.toThrow(
      /100 of \d+ routes are no longer listed \(limit 50\); nothing was withdrawn/,
    );
    const active = await queryRows<{ n: number }>(
      db,
      sql`SELECT count(*)::int AS n FROM source_records WHERE withdrawn_at IS NULL`,
    );
    expect(active[0]?.n).toBe(all.length);

    expect(await run(true)).toMatchObject({ withdrawn: 100 });
  });

  it("fetches the crags of climbs without a start once, again when they change or failed", async () => {
    const climbAt = (version: number) => ({
      ...climb,
      version,
      associations: { waypoints: climb.associations.waypoints.map((point) => ({ ...point, version })) },
    });
    const run = async (version: number, crag: unknown, full = false) => {
      const client = fakeClient({ 1562829: version }, { 1562829: climbAt(version) });
      vi.mocked(client.getWaypoint).mockImplementation(async () => {
        if (crag instanceof Error) {
          throw crag;
        }
        return crag;
      });
      const log = vi.fn();
      const now = clock("2027-01-25T03:00:00Z");
      const result = await runCamptocampImport({ db, client, ...SOURCES, full, allowWithdraw: true, now, log });
      const starts = await queryRows<{ name: string }>(
        db,
        sql`SELECT n.name FROM leg_access_points lap JOIN nodes n ON n.id = lap.node_id
          JOIN legs l ON l.id = lap.leg_id WHERE l.external_id = '1562829'`,
      );
      const asked = vi.mocked(client.getWaypoint).mock.calls.map(([id]) => id);
      return { result, asked, log, starts: starts.map(({ name }) => name) };
    };
    const record = (version: number, name: string) => ({
      ...crag277387,
      version,
      associations: {
        waypoints: crag277387.associations.waypoints.map((point) => ({
          ...point,
          locales: [{ lang: "fr", title: name }],
        })),
        recent_outings: { documents: [{ author: { name: "Example User", user_id: 42 } }] },
      },
    });

    const down = await run(1, new Error("GET /waypoints/277387: 503 after 3 attempts"));
    expect(down).toMatchObject({
      asked: ["277387"],
      starts: ["Salvan"],
      result: { failed: [277387], cragsFetched: 0 },
    });
    expect(down.log).toHaveBeenCalledWith("Crag 277387: GET /waypoints/277387: 503 after 3 attempts");

    const next = await run(1, record(1, "Parking"));
    expect(next).toMatchObject({ asked: ["277387"], starts: ["Parking"], result: { failed: [], cragsFetched: 1 } });
    expect(next.result.coverage.fromCrag).toEqual({ starts: 1, links: 0 });
    const [stored] = await queryRows<{ payload: string }>(
      db,
      sql`SELECT payload::text AS payload FROM source_records WHERE kind = 'crag'`,
    );
    expect(stored?.payload).not.toMatch(/Example|author|user_id|outing/);

    // Unchanged: not asked again, but still used.
    expect(await run(1, null)).toMatchObject({ asked: [], starts: ["Parking"] });
    // Another access point linked doesn't change the crag's version: a full run finds it.
    expect(await run(1, record(1, "Village"), true)).toMatchObject({ asked: ["277387"], starts: ["Village"] });
    expect(await run(2, record(2, "Gare"))).toMatchObject({ asked: ["277387"], starts: ["Gare"] });
    // Gone from Camptocamp: back to the crag itself.
    expect(await run(3, null)).toMatchObject({ asked: ["277387"], starts: ["Salvan"], result: { failed: [] } });
  });

  it("asks for a route's titles only where it has several", async () => {
    const languages = (...available_langs: string[]) => ({ available_langs });
    const client = fakeClient(
      { 48889: 9, 157754: 9 },
      { 48889: { ...route48889, ...languages("de", "fr") }, 157754: { ...route157754, ...languages("fr", "es") } },
    );
    vi.mocked(client.getRouteTexts).mockResolvedValue({
      ...route48889,
      locales: [...route48889.locales, { lang: "fr", title: "Depuis Färmel", title_prefix: "Landvogtehore" }],
    });
    const now = clock("2027-02-01T03:00:00Z");
    await runCamptocampImport({ db, client, ...SOURCES, full: false, allowWithdraw: true, now });
    expect(vi.mocked(client.getRouteTexts).mock.calls).toEqual([[48889]]);
    const legs = await queryRows(
      db,
      sql`SELECT external_id, titles FROM legs WHERE external_id IN ('48889', '157754') ORDER BY external_id`,
    );
    expect(legs).toEqual([
      { external_id: "157754", titles: null },
      { external_id: "48889", titles: { fr: "Landvogtehore: Depuis Färmel" } },
    ]);
  });

  it("logs progress every 100 routes", async () => {
    const ids = Array.from({ length: 100 }, (_, i) => 2000 + i);
    const client = fakeClient(Object.fromEntries(ids.map((id) => [id, 1])), {});
    const log = vi.fn();
    await runCamptocampImport({
      db,
      client,
      ...SOURCES,
      full: false,
      now: clock("2027-01-11T03:00:00Z"),
      log,
    });
    expect(log).toHaveBeenCalledWith("Fetched 100 of 100");
  });
});
