import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lineBlob } from "@/lib/sources/line-blob";
import type { AstraSource } from "@/lib/sources/astra-routes/stage";
import { lv95ToLonLat } from "@/lib/geo";
import { NamedPlaces } from "@/lib/tours/named-places";
import { packTours, unpackTours } from "@/lib/tours/pack";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { findTour, loadTours } from "@/server/tours/load";
import { seedSample } from "@/server/tours/sample";
import { liveVersions } from "@/server/versions";
import { readAstraRoutes } from "./geopackage";
import { runAstraImport } from "./import";

let client: PGlite;
let db: Db;
const folder = mkdtempSync(join(tmpdir(), "astra-routes-"));

const PLACES = new NamedPlaces([
  { id: "top", kind: "summit", name: "Gipfel", position: lv95ToLonLat([2_690_000, 1_166_500]), elevationM: 2310 },
]);
const SEEDED = new Date("2026-12-14T03:00:00Z");
const LATER = new Date("2027-01-02T03:47:00Z");

/** From Andermatt over the Oberalppass's height to the pass: near two of the sample's stops. */
const TRAVERSE = lineBlob([
  [2_688_400, 1_165_600, 1440],
  [2_690_000, 1_166_500, 2300],
  [2_694_300, 1_168_300, 2040],
]);
const FAR = lineBlob([
  [2_600_000, 1_100_000, 1440],
  [2_610_000, 1_100_000, 1900],
]);

function geopackage(name: string, stages: { route: string; geom: Uint8Array }[]): string {
  const path = join(folder, name);
  const file = new DatabaseSync(path);
  file.exec(`CREATE TABLE Route (fid INTEGER PRIMARY KEY, NrR TEXT, NameR TEXT, Typ_TR TEXT, Richtung TEXT);
    CREATE TABLE Etappe (fid INTEGER PRIMARY KEY, NrR TEXT, NrEtappe INTEGER, Abwicklung TEXT, HoeheAufE REAL,
      HoeheAbE REAL, DistanzE INTEGER, ZeitStZiE REAL, ZeitZiStE REAL, NameS TEXT, NameZ TEXT, TechnikE TEXT, KonditionE TEXT, geom BLOB);
    CREATE TABLE Weg (fid INTEGER PRIMARY KEY, BelagTLM TEXT, IsSTrail INTEGER, VerkehrM TEXT, geom BLOB)`);
  file.prepare("INSERT INTO Weg (BelagTLM, IsSTrail, VerkehrM, geom) VALUES ('paved', 0, '', ?)").run(TRAVERSE);
  for (const { route, geom } of stages) {
    file
      .prepare("INSERT INTO Route (NrR, NameR, Typ_TR, Richtung) VALUES (?, ?, 'local', 'beide')")
      .run(route, `Bike ${route}`);
    file
      .prepare(
        `INSERT INTO Etappe (NrR, NrEtappe, Abwicklung, HoeheAufE, HoeheAbE, DistanzE, NameS, NameZ, TechnikE, KonditionE, geom)
         VALUES (?, 0, 'Hinweg', 900, 300, 9, 'Andermatt', 'Oberalp', 'easy', 'medium', ?)`,
      )
      .run(route, geom);
  }
  file.close();
  return path;
}

const run = (path: string, source: AstraSource = "mountainbikeland") =>
  runAstraImport({ db, source, data: readAstraRoutes(path), places: PLACES, now: () => LATER });
const records = () =>
  queryRows<{ id: string }>(
    db,
    sql`SELECT external_id AS id FROM source_records WHERE source = 'mountainbikeland' ORDER BY external_id`,
  );

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, SEEDED, "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
  rmSync(folder, { recursive: true });
});

describe("runAstraImport", () => {
  it("replaces the source's tours with the file's and leaves Camptocamp's alone", async () => {
    const skiTours = await loadTours(db, "skitouring");
    const before = await liveVersions(db);
    const result = await run(
      geopackage("first.gpkg", [
        { route: "1", geom: TRAVERSE },
        { route: "2", geom: FAR },
      ]),
    );
    expect(result).toEqual({ importedAt: LATER.toISOString(), tours: 2, withStops: 1, withHutAbroad: 0 });

    const tours = await loadTours(db, "mountain_biking");
    // The second starts and ends abroad, far from any stop.
    expect(tours.map((tour) => [tour.title, tour.accessPoints.some((end) => end.stops.length > 0)])).toEqual([
      ["Bike 1", true],
      ["Bike 2", false],
    ]);
    expect(tours[0]).toMatchObject({
      title: "Bike 1",
      routeType: "traverse",
      oneWay: true,
      grade: { label: "S0", original: "easy" },
      sources: [{ source: "mountainbikeland", fetchedAt: LATER.toISOString() }],
    });
    expect(tours[0]?.accessPoints.map((point) => point.stops[0]?.name)).toEqual(["Andermatt", "Oberalppass"]);
    expect(tours[0]?.points.map((point) => [point.kind, point.name])).toEqual([["summit", "Gipfel"]]);
    expect(unpackTours(packTours("mountain_biking", tours))).toEqual(tours);

    // Only the first runs on the network's piece.
    const surfaces = await Promise.all(tours.map(async ({ id }) => (await findTour(db, id))?.surface));
    expect(surfaces).toEqual([{ paved: 6.5, unpaved: 0, singleTrail: 0, unknown: 0 }, null]);

    expect(await records()).toEqual([{ id: "1-0-out" }, { id: "2-0-out" }]);
    expect(await loadTours(db, "skitouring")).toEqual(skiTours);
    // The page's cached tours are keyed by this.
    expect((await liveVersions(db)).tours).not.toBe(before.tours);
  });

  it("keeps a tour's ID over an import and drops tours that left the file", async () => {
    const [before] = await loadTours(db, "mountain_biking");
    await run(geopackage("again.gpkg", [{ route: "1", geom: TRAVERSE }]));
    expect((await loadTours(db, "mountain_biking")).map((tour) => tour.id)).toEqual([before?.id]);
    expect(await records()).toEqual([{ id: "1-0-out" }]);
  });

  it("imports Wanderland's hikes next to the rides, each source replacing only its own", async () => {
    const rides = await loadTours(db, "mountain_biking");
    const others = (await loadTours(db, "hiking")).filter((tour) => tour.sources[0].source !== "wanderland");
    // The same route number in both files.
    await run(geopackage("hikes.gpkg", [{ route: "1", geom: TRAVERSE }]), "wanderland");
    const hikes = await loadTours(db, "hiking");
    expect(hikes.filter((tour) => tour.sources[0].source !== "wanderland")).toEqual(others);
    const added = hikes.filter((tour) => tour.sources[0].source === "wanderland");
    expect(added).toMatchObject([
      { title: "Bike 1", grade: { label: "T1" }, sources: [{ url: "https://schweizmobil.ch/de/wanderland/route-1" }] },
    ]);
    expect(unpackTours(packTours("hiking", hikes))).toEqual(hikes);
    expect(await loadTours(db, "mountain_biking")).toEqual(rides);
  });

  it("lists a hike once that Camptocamp has too, until the lines no longer match", async () => {
    const shown = async () => (await loadTours(db, "hiking")).filter((tour) => tour.title === "Bike 1");
    const [hike] = await shown();
    // As if Camptocamp had the same line: one of its hikes gets it.
    const [other] = (await loadTours(db, "hiking")).filter((tour) => tour.sources[0].source === "camptocamp");
    await db.execute(sql`UPDATE legs SET route_type = 'traverse' WHERE id = ${other?.id}`);
    await db.execute(sql`DELETE FROM leg_lines WHERE leg_id = ${other?.id}`);
    await db.execute(sql`INSERT INTO leg_lines (leg_id, source, line, has_elevation)
      SELECT ${other?.id}, 'camptocamp', line, has_elevation FROM leg_lines WHERE leg_id = ${hike?.id}`);
    const file = geopackage("same.gpkg", [{ route: "1", geom: TRAVERSE }]);
    await run(file, "wanderland");
    const hikes = await loadTours(db, "hiking");
    expect(hikes.find((tour) => tour.id === other?.id)).toBeUndefined();
    const [merged] = await shown();
    expect(merged).toMatchObject({
      id: hike?.id,
      sources: [{ source: "wanderland" }],
      alsoAt: [{ id: other?.id, source: "camptocamp", title: other?.title }],
    });
    // With its own waypoints only.
    expect(other?.points.length).toBeGreaterThan(0);
    expect(merged?.points).toEqual(hike?.points);
    expect(merged?.waypointOrder).toEqual(hike?.waypointOrder);
    expect(unpackTours(packTours("hiking", hikes))).toEqual(hikes);

    await db.execute(sql`DELETE FROM leg_lines WHERE leg_id = ${other?.id}`);
    await run(file, "wanderland");
    expect(await shown()).toMatchObject([{ id: hike?.id, alsoAt: [] }]);
    expect((await loadTours(db, "hiking")).some((tour) => tour.id === other?.id)).toBe(true);
  });

  it("changes nothing when no stage belongs to a route", async () => {
    const { stages } = readAstraRoutes(join(folder, "again.gpkg"));
    await expect(
      runAstraImport({ db, source: "mountainbikeland", data: { ways: [], routes: [], stages }, places: PLACES }),
    ).rejects.toThrow("nothing was changed");
    expect(await loadTours(db, "mountain_biking")).toHaveLength(1);
  });
});
