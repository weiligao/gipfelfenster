import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { eq, sql } from "drizzle-orm";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as schema from "@/server/db/schema";
import { mergeSameTours } from "./merge";

let client: PGlite;
let db: PgliteDatabase<typeof schema>;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
}, 60_000);

afterAll(async () => {
  await client.close();
});

/** A ski tour north to a summit at 46.65° N, its line at `lon`. */
async function skiTour(source: "camptocamp" | "swisstopo", lon: number, summitM: number): Promise<number> {
  const [leg] = await db
    .insert(schema.legs)
    .values({
      source,
      externalId: "1",
      kind: "day-tour",
      activity: "skitouring",
      title: "Tour",
      lang: "de",
      url: "https://example.org",
      routeType: "round-trip",
      ascentM: 1000,
      gradeRank: 4,
    })
    .returning({ id: schema.legs.id });
  const legId = leg?.id ?? -1;
  const places = await db
    .insert(schema.nodes)
    .values([
      {
        kind: "access-point",
        name: "Start",
        elevationM: 3000,
        position: { x: lon, y: 46.6 },
        source,
        externalId: "start",
      },
      { kind: "hut", name: "Hut", elevationM: 2000, position: { x: lon, y: 46.62 }, source, externalId: "hut" },
      { kind: "summit", name: "Top", elevationM: summitM, position: { x: lon, y: 46.65 }, source, externalId: "top" },
      {
        kind: "summit",
        name: "Unknown",
        elevationM: null,
        position: { x: lon, y: 46.7 },
        source,
        externalId: "unknown",
      },
    ])
    .returning({ id: schema.nodes.id });
  const [start, ...points] = places.map(({ id }) => ({ legId, nodeId: id }));
  await db.insert(schema.legAccessPoints).values(start ? [start] : []);
  await db.insert(schema.legPoints).values(points);
  await db.execute(sql`
    INSERT INTO leg_lines (leg_id, source, line, has_elevation)
    VALUES (${legId}, ${source}, ST_GeomFromText(${`LINESTRING Z(${lon} 46.6 0, ${lon} 46.65 0)`}, 4326), false)`);
  return legId;
}

it("matches ski tours by their highest waypoint, and undoes it when that changes", async () => {
  const shown = await skiTour("swisstopo", 8.6, 2500);
  // About 75 m farther east: more than on a path, but enough in snow.
  const other = await skiTour("camptocamp", 8.601, 2510);
  const sameAs = async () =>
    (await db.select({ sameAs: schema.legs.sameAs }).from(schema.legs).where(eq(schema.legs.id, other)))[0]?.sameAs;

  await mergeSameTours(db);
  expect(await sameAs()).toBe(shown);

  // A barrier-free trail stays in the list, for its filter.
  await db.update(schema.legs).set({ gradeOriginal: "handicap-easy" }).where(eq(schema.legs.id, other));
  await mergeSameTours(db);
  expect(await sameAs()).toBeNull();
  await db.update(schema.legs).set({ gradeOriginal: null }).where(eq(schema.legs.id, other));

  await db.update(schema.nodes).set({ elevationM: 2530 }).where(eq(schema.nodes.elevationM, 2510));
  await mergeSameTours(db);
  expect(await sameAs()).toBeNull();

  // As hikes, the one from the hut on is a variant, until the lines no longer match.
  await db.update(schema.legs).set({ activity: "hiking" });
  const variantsOf = async (id: number) =>
    (await db.select({ variants: schema.legs.variants }).from(schema.legs).where(eq(schema.legs.id, id)))[0]?.variants;
  const move = (line: string) =>
    db.execute(sql`UPDATE leg_lines SET line = ST_GeomFromText(${line}, 4326) WHERE leg_id = ${other}`);
  await move("LINESTRING Z(8.6005 46.62 0, 8.6005 46.65 0)");
  await mergeSameTours(db);
  expect(await sameAs()).toBeNull();
  expect([await variantsOf(shown), await variantsOf(other)]).toEqual([[other], [shown]]);
  await move("LINESTRING Z(8.7 46.62 0, 8.7 46.65 0)");
  await mergeSameTours(db);
  expect([await variantsOf(shown), await variantsOf(other)]).toEqual([[], []]);
});
