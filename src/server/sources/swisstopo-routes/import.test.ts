import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import moleson from "@/lib/sources/swisstopo-routes/fixtures/snowshoe-4775.json";
import { packTours, unpackTours } from "@/lib/tours/pack";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTours } from "@/server/tours/load";
import { seedSample } from "@/server/tours/sample";
import { liveVersions } from "@/server/versions";
import { readElevations } from "./elevation";
import { readSwisstopoRoutes } from "./geopackage";
import { runSwisstopoImport } from "./import";

const folder = mkdtempSync(join(tmpdir(), "swisstopo-routes-"));
afterAll(() => rmSync(folder, { recursive: true }));

describe("readElevations", () => {
  const grid = (name: string, rows: string[]) => {
    const path = join(folder, name);
    const header = ["ncols 3", "nrows 3", "xllcorner 600000", "yllcorner 200000", "cellsize 25", "NODATA_value -9999"];
    writeFileSync(path, [...header, ...rows].join("\r\n"));
    return path;
  };

  it("interpolates between the centers of the cells, the first row in the north", async () => {
    const path = grid("grid.asc", ["10 20 30", "40 50 60", "70 80 -9999"]);
    const elevations = await readElevations(path, [
      [2_600_012.5, 1_200_062.5],
      [2_600_025, 1_200_050],
      [2_600_050, 1_200_025], // Next to the cell without a value.
      [2_700_000, 1_200_050], // Outside.
    ]);
    expect(elevations).toEqual([10, 30, null, null]);
  });

  it("throws on a file that is cut off or in another format", async () => {
    const place = [[2_600_025, 1_200_050]] as const;
    await expect(readElevations(grid("short.asc", ["10 20 30"]), place)).rejects.toThrow("1 rows instead of 3");
    const narrow = grid("narrow.asc", ["10 20", "40 50", "70 80"]);
    await expect(readElevations(narrow, place)).rejects.toThrow("has 2 values");
    const other = join(folder, "other.asc");
    writeFileSync(other, "<html>");
    await expect(readElevations(other, place)).rejects.toThrow("Expected ncols");
  });
});

describe("runSwisstopoImport", () => {
  const LATER = new Date("2027-01-04T03:47:00Z");
  let client: PGlite;
  let db: Db;

  beforeAll(async () => {
    client = await PGlite.create({ extensions: { postgis, pg_trgm } });
    const pglite = drizzle(client, { schema });
    await migrate(pglite, { migrationsFolder: "drizzle" });
    db = pglite;
    await seedSample(db, new Date("2026-12-14T03:00:00Z"), "2026-12-14");
  }, 60_000);

  afterAll(async () => {
    await client.close();
  });

  /** A file with the sample's route, with other IDs and values, and a line without a route. */
  function geopackage(name: string, rows: Partial<typeof moleson.row>[]): string {
    const path = join(folder, name);
    const file = new DatabaseSync(path);
    file.exec(`CREATE TABLE snowshoe_routes_2056 (fid INTEGER PRIMARY KEY, sacid INTEGER, name TEXT, name_de TEXT,
      name_fr TEXT, name_it TEXT, target_name TEXT, target_altitude REAL, ascent_altitude INTEGER,
      descent_altitude INTEGER, difficulty_de TEXT, url_sac_de TEXT, geom BLOB)`);
    for (const rest of [...rows, { url_sac_de: null }]) {
      const row = { ...moleson.row, ...rest, geom: Buffer.from(moleson.geom, "base64") };
      file
        .prepare(
          `INSERT INTO snowshoe_routes_2056 (${Object.keys(row).join(", ")})
           VALUES (${Object.keys(row)
             .map(() => "?")
             .join(", ")})`,
        )
        .run(...Object.values(row));
    }
    file.close();
    return path;
  }
  const run = (path: string, outside = false) =>
    runSwisstopoImport({
      db,
      routes: readSwisstopoRoutes("snowshoe", path),
      elevationsOf: (places) =>
        Promise.resolve(
          places.map((_, i) => (outside ? null : (moleson.elevations[i % moleson.elevations.length] ?? null))),
        ),
      now: () => LATER,
    });
  const added = async () => (await loadTours(db, "snowshoeing")).filter((t) => t.sources[0].source === "swisstopo");

  it("replaces the source's tours with the file's, reports what it left out, and leaves the others alone", async () => {
    const [before] = await added();
    const others = (await loadTours(db, "snowshoeing")).filter((tour) => tour.sources[0].source !== "swisstopo");
    const versions = await liveVersions(db);
    const result = await run(
      geopackage("routes.gpkg", [{}, { sacid: 1 }, { sacid: 2, ascent_altitude: 600, descent_altitude: 600 }]),
    );
    expect(result).toMatchObject({ routes: 3, tours: 3, leftOut: {} });

    const tours = await loadTours(db, "snowshoeing");
    expect((await added()).map((tour) => tour.id)).toContain(before?.id);
    expect(await added()).toHaveLength(3);
    // The third states 600 m of ascent, but its line climbs about 810 m.
    expect((await added()).map((tour) => [tour.climbMethod, (tour.ascentM ?? 0) > 700])).toEqual([
      ["stated", true],
      ["stated", true],
      ["calculated", true],
    ]);
    expect((await added())[0]).toMatchObject({
      title: "Crête du Moléson: Von Les Rosalys",
      accessPoints: [{ name: "Start", stops: [{ name: "Les Paccots" }] }],
      sources: [{ url: moleson.row.url_sac_de, fetchedAt: LATER.toISOString() }],
    });
    expect(tours.filter((tour) => tour.sources[0].source !== "swisstopo")).toEqual(others);
    expect(unpackTours(packTours("snowshoeing", tours))).toEqual(tours);
    expect((await liveVersions(db)).tours).not.toBe(versions.tours);
  });

  it("changes nothing when no route is in the elevation model", async () => {
    const tours = await added();
    await expect(run(geopackage("outside.gpkg", [{}]), true)).rejects.toThrow("nothing was changed");
    expect(await added()).toEqual(tours);
  });
});
