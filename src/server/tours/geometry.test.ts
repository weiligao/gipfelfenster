import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTourGeometry, loadTourTrack } from "./geometry";
import { seedSample } from "./sample";

let client: PGlite;
let db: Db;

const NOW = new Date("2026-12-14T03:00:00Z");

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, NOW, "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
});

async function idOf(source: string, externalId: string): Promise<number> {
  const rows = await queryRows<{ leg_id: number }>(
    db,
    sql`SELECT leg_id FROM leg_links WHERE source = ${source} AND external_id = ${externalId} ORDER BY leg_id LIMIT 1`,
  );
  return rows[0]?.leg_id ?? -1;
}

describe("loadTourGeometry", () => {
  it("has a tour's line and waypoints, credited to its source", async () => {
    const geometry = await loadTourGeometry(db, await idOf("mountainbikeland", "409-0-out"));
    expect(geometry).toMatchObject({
      source: {
        name: "Mountainbikeland Schweiz (ASTRA)",
        url: "https://schweizmobil.ch/de/mountainbikeland/route-409",
      },
      asOf: NOW.toISOString(),
      method: "stated",
    });
    const { line, waypoints } = geometry?.value ?? {};
    expect(line?.length).toBeGreaterThan(1);
    // Longitude first, as GeoJSON has it, and no elevation.
    for (const vertex of line ?? []) {
      expect(vertex).toHaveLength(2);
      expect(vertex[0]).toBeCloseTo(8.5, 0);
      expect(vertex[1]).toBeCloseTo(46.6, 0);
    }
    expect(waypoints?.map((waypoint) => waypoint.kind)).toContain("access-point");
  });

  it("has only the waypoints when the source has no line", async () => {
    const geometry = await loadTourGeometry(db, await idOf("camptocamp", "157754"));
    expect(geometry?.value.line).toBeNull();
    expect(geometry?.value.waypoints).toContainEqual({
      name: "Six Madun",
      kind: "summit",
      end: null,
      elevationM: 2928,
      position: { lon: expect.closeTo(8.66, 1), lat: expect.closeTo(46.62, 1) },
    });
  });

  it("tells where a traverse starts and ends, and that a round trip can start and end anywhere it is reached", async () => {
    const endsOf = async (id: number) =>
      (await loadTourGeometry(db, id))?.value.waypoints.flatMap(({ end }) => end ?? []).sort();
    const [traverse] = await queryRows<{ id: number }>(
      db,
      sql`SELECT id FROM legs WHERE route_type = 'traverse'
        AND (SELECT count(*) FROM leg_access_points a WHERE a.leg_id = legs.id) = 2 ORDER BY id LIMIT 1`,
    );
    expect(await endsOf(traverse?.id ?? -1)).toEqual(["end", "start"]);
    expect(await endsOf(await idOf("mountainbikeland", "409-0-out"))).toEqual(["both"]);
  });

  it("takes a traverse's last access point as its end, not one it passes", async () => {
    // Oberalppass to Andermatt, with its hut as a third access point.
    const id = await idOf("camptocamp", "157754");
    const hut = sql`SELECT ${id}::int AS leg_id, n.id AS node_id FROM leg_points p JOIN nodes n ON n.id = p.node_id
      WHERE p.leg_id = ${id} AND n.kind = 'hut'`;
    await db.execute(sql`INSERT INTO leg_access_points (leg_id, node_id) ${hut}`);
    const ends = (await loadTourGeometry(db, id))?.value.waypoints.map(({ kind, name, end }) => [kind, name, end]);
    await db.execute(sql`DELETE FROM leg_access_points a USING (${hut}) h
      WHERE a.leg_id = h.leg_id AND a.node_id = h.node_id`);
    expect(ends).toContainEqual(["access-point", "Oberalppass, Bahnhof", "start"]);
    expect(ends).toContainEqual(["hut", expect.stringContaining("Maighels"), null]);
    expect(ends).toContainEqual(["access-point", "Andermatt", "end"]);
  });

  it("is null for a tour that doesn't exist", async () => {
    expect(await loadTourGeometry(db, 999_999)).toBeNull();
  });
});

describe("loadTourTrack", () => {
  it("has the title, the line and the waypoints for a GPX file", async () => {
    const track = await loadTourTrack(db, await idOf("mountainbikeland", "409-0-out"), "de");
    expect(track?.title).toContain("Furka Bike");
    expect(track?.source.url).toBe("https://schweizmobil.ch/de/mountainbikeland/route-409");
    expect(track?.line.length).toBeGreaterThan(1);
    expect(track?.waypoints.length).toBeGreaterThan(1);
  });

  it("has the title in the visitor's language, the source's otherwise", async () => {
    const id = await idOf("swisstopo", "snowshoe-4775");
    expect((await loadTourTrack(db, id, "fr"))?.title).toBe("Crête du Moléson: Des Rosalys");
    expect((await loadTourTrack(db, id, "it"))?.title).toBe("Crête du Moléson: Von Les Rosalys");
  });

  it("is null without a line, or without a tour", async () => {
    expect(await loadTourTrack(db, await idOf("camptocamp", "157754"), "de")).toBeNull();
    expect(await loadTourTrack(db, 999_999, "de")).toBeNull();
  });
});
