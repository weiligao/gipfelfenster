import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lv95ToLonLat } from "@/lib/geo";
import { lineBlob } from "@/lib/sources/line-blob";
import type { TrailSource } from "@/lib/sources/astra-winter-trails/trail";
import { NamedPlaces, type NamedPlace } from "@/lib/tours/named-places";
import { packTours, unpackTours } from "@/lib/tours/pack";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTours } from "@/server/tours/load";
import { seedSample } from "@/server/tours/sample";
import { liveVersions } from "@/server/versions";
import { readTrails } from "./geopackage";
import { runTrailsImport } from "./import";

let client: PGlite;
let db: Db;
const folder = mkdtempSync(join(tmpdir(), "snowshoe-trails-"));
const LATER = new Date("2027-01-05T03:47:00Z");
const PAGE = "https://schweizmobil.ch/de/schneeschuhwandern/route-875";

/** A file with these trails from Andermatt to the Oberalppass, near two of the sample's stops, up to a height or none. */
function geopackage(
  name: string,
  trails: { id: string; page: string | null }[],
  table = "Schneeschuhwanderwege",
): string {
  const path = join(folder, name);
  const file = new DatabaseSync(path);
  file.exec(`CREATE TABLE ${table} (fid INTEGER PRIMARY KEY, geom BLOB, NrR_ID TEXT, NrR TEXT, NameR TEXT,
    BeschreibR TEXT, AOrt TEXT, ZOrt TEXT, Richtung TEXT, HoeheAufR INTEGER, HoeheAbR INTEGER, HoeheMaxR INTEGER,
    LaengeR REAL, ZeitStZiR INTEGER, ZeitZiStR INTEGER, TechnikR TEXT, ChmURL_de TEXT)`);
  const geom = lineBlob([
    [2_688_400, 1_165_600, 1440],
    [2_690_000, 1_166_500, 2300],
    [2_694_300, 1_168_300, 2040],
  ]);
  for (const { id, page } of trails) {
    file
      .prepare(
        `INSERT INTO ${table} (geom, NrR_ID, NameR, BeschreibR, AOrt, ZOrt, Richtung, HoeheAufR, HoeheAbR,
           HoeheMaxR, LaengeR, ZeitStZiR, ZeitZiStR, TechnikR, ChmURL_de)
         VALUES (?, ?, ?, 'Andermatt - Oberalp', 'Andermatt', '156284', 'beide', 900, 300, 2300, 6.4, 150, 130, 'leicht', ?)`,
      )
      .run(geom, id, `Trail ${id}`, page);
  }
  file.close();
  return path;
}

/** The trails pass within 100 m of it. */
const HUT: NamedPlace = {
  id: "osm-way/1",
  kind: "hut",
  name: "Rifugio",
  position: lv95ToLonLat([2_690_000, 1_166_550]),
  elevationM: 2300,
  isUnofficial: true,
};

const run = (path: string, source: TrailSource = "snowshoe_trails", names: NamedPlace[] = []) =>
  runTrailsImport({ db, source, trails: readTrails(source, path), places: new NamedPlaces(names), now: () => LATER });

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, new Date("2026-12-14T03:00:00Z"), "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
  rmSync(folder, { recursive: true });
});

describe("runTrailsImport", () => {
  it("replaces the source's trails with the file's, and lists one that a canton and SchweizMobil have once", async () => {
    const others = async () =>
      (await loadTours(db, "snowshoeing")).filter((tour) => tour.sources[0].source !== "snowshoe_trails");
    const [before, versions] = [await others(), await liveVersions(db)];
    const result = await run(
      geopackage("trails.gpkg", [
        { id: "78001", page: null },
        { id: "69001", page: PAGE },
      ]),
    );
    expect(result).toEqual({ importedAt: LATER.toISOString(), tours: 2, withStops: 2, withHutAbroad: 0 });

    const tours = await loadTours(db, "snowshoeing");
    const trails = tours.filter((tour) => tour.sources[0].source === "snowshoe_trails");
    expect(trails).toMatchObject([
      {
        title: "Trail 69001",
        routeType: "traverse",
        oneWay: false,
        grade: { label: "WT1–WT2", original: "leicht" },
        sources: [{ url: PAGE }],
        alsoAt: [{ source: "snowshoe_trails", title: "Trail 78001" }],
      },
    ]);
    expect(trails[0]?.accessPoints.map((end) => [end.name, end.stops[0]?.name])).toEqual([
      ["Andermatt", "Andermatt"],
      ["Oberalp", "Oberalppass"],
    ]);
    // Its own page and the federal map's survive the cache.
    expect(unpackTours(packTours("snowshoeing", tours))).toEqual(tours);
    expect(await others()).toEqual(before);
    expect((await liveVersions(db)).tours).not.toBe(versions.tours);
  });

  it("counts the trails that pass a hut abroad", async () => {
    const result = await run(geopackage("hut.gpkg", [{ id: "69001", page: PAGE }]), "snowshoe_trails", [HUT]);
    expect(result).toMatchObject({ tours: 1, withHutAbroad: 1 });
  });

  it("imports winter hiking trails as a tour type of their own, without a grade", async () => {
    const [snowshoe, versions] = [await loadTours(db, "snowshoeing"), await liveVersions(db)];
    const page = "https://schweizmobil.ch/de/winterwandern/route-162";
    const trails = [
      { id: "78001", page: null },
      { id: "75008", page },
    ];
    expect(await run(geopackage("winter.gpkg", trails, "Winterwanderwege"), "winter_trails")).toMatchObject({
      tours: 2,
    });
    const tours = await loadTours(db, "winter_hiking");
    // The sample's trail went with the file; one that a canton and SchweizMobil both have is listed once.
    expect(tours).toMatchObject([
      { title: "Trail 75008", grade: null, sources: [{ url: page }], alsoAt: [{ title: "Trail 78001" }] },
    ]);
    expect(unpackTours(packTours("winter_hiking", tours))).toEqual(tours);
    expect(await loadTours(db, "snowshoeing")).toEqual(snowshoe);
    expect((await liveVersions(db)).tours).not.toBe(versions.tours);
  });

  it("changes nothing when the file has no trails", async () => {
    const before = await loadTours(db, "snowshoeing");
    await expect(run(geopackage("empty.gpkg", []))).rejects.toThrow("nothing was changed");
    expect(await loadTours(db, "snowshoeing")).toEqual(before);
  });
});
