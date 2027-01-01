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
import { lineBlob } from "@/lib/sources/line-blob";
import type { SkiStyle } from "@/lib/ski-styles";
import { NamedPlaces } from "@/lib/tours/named-places";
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
const folder = mkdtempSync(join(tmpdir(), "cross-country-trails-"));
const LATER = new Date("2027-01-08T03:47:00Z");

/** A file with these trails from Andermatt to the Oberalppass, near two of the sample's stops. */
function geopackage(name: string, trails: { number: string; course: string }[]): string {
  const path = join(folder, name);
  const file = new DatabaseSync(path);
  file.exec(`CREATE TABLE Route (fid INTEGER PRIMARY KEY, geom BLOB, Abwicklung TEXT, AOrt TEXT, ZOrt TEXT,
    HoeheAbR INTEGER, HoeheAufR INTEGER, KonditionR TEXT, LaengeR INTEGER, Richtung TEXT, NameR TEXT, NrR TEXT)`);
  const geom = lineBlob([
    [2_688_400, 1_165_600, 1440],
    [2_694_300, 1_168_300, 2040],
  ]);
  for (const { number, course } of trails) {
    file
      .prepare(
        `INSERT INTO Route (geom, Abwicklung, AOrt, ZOrt, HoeheAbR, HoeheAufR, KonditionR, LaengeR, Richtung, NameR, NrR)
         VALUES (?, ?, 'Andermatt', 'Oberalp', 0, 600, 'difficult', 7, 'beide', ?, ?)`,
      )
      .run(geom, course, `Trail ${number}`, number);
  }
  file.close();
  return path;
}

const STYLES = new Map<string, SkiStyle[]>([["901", ["skating"]]]);
const run = (path: string, styles = STYLES) =>
  runTrailsImport({ db, trails: readTrails(path), places: new NamedPlaces([]), styles, now: () => LATER });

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
  it("replaces the trails with the file's, and no other tour", async () => {
    const [winterHikes, versions] = [await loadTours(db, "winter_hiking"), await liveVersions(db)];
    const path = geopackage("trails.gpkg", [
      { number: "901", course: "Hinweg" },
      { number: "901", course: "Rückweg" },
    ]);
    expect(await run(path)).toEqual({
      importedAt: LATER.toISOString(),
      tours: 1,
      withStops: 1,
      withHutAbroad: 0,
      withStyle: 1,
    });

    const tours = await loadTours(db, "cross_country_skiing");
    expect(tours).toMatchObject([
      {
        title: "Trail 901",
        routeType: "traverse",
        skiStyles: ["skating"],
        grade: { label: "difficult", rank: 3 },
        sources: [{ url: "https://schweizmobil.ch/de/langlaufen/route-901" }],
      },
    ]);
    expect(tours[0]?.accessPoints.map((end) => end.stops[0]?.name)).toEqual(["Andermatt", "Oberalppass"]);
    expect(unpackTours(packTours("cross_country_skiing", tours))).toEqual(tours);
    expect(await loadTours(db, "winter_hiking")).toEqual(winterHikes);
    expect((await liveVersions(db)).tours).not.toBe(versions.tours);
  });

  it("changes nothing when no trail has a style", async () => {
    const before = await loadTours(db, "cross_country_skiing");
    const path = geopackage("no-style.gpkg", [{ number: "902", course: "Hinweg" }]);
    await expect(run(path)).rejects.toThrow("nothing was changed");
    expect(await loadTours(db, "cross_country_skiing")).toEqual(before);
  });

  it("changes nothing when the file has no trails", async () => {
    const before = await loadTours(db, "cross_country_skiing");
    await expect(run(geopackage("empty.gpkg", []))).rejects.toThrow("nothing was changed");
    expect(await loadTours(db, "cross_country_skiing")).toEqual(before);
  });
});
