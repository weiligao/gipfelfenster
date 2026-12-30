import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { lv95ToLonLat } from "@/lib/geo";
import type { Line } from "@/lib/walks/network";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { runWalks } from "./run";

const [EAST, NORTH] = [2_600_000, 1_200_000];

let client: PGlite;
let db: Db;

const at = (x: number, y: number) => {
  const { lon, lat } = lv95ToLonLat([EAST + x, NORTH + y]);
  return { x: lon, y: lat };
};
const node = { kind: "access-point", source: "wanderland" } as const;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await db.insert(schema.stops).values([
    { id: "across", name: "Across the gorge", position: at(0, 300) },
    { id: "near", name: "Village", position: at(900, 0) },
    { id: "far", name: "Town", position: at(5000, 0) },
    { id: "untimed", name: "No timetable", position: at(500, 0), hasTimetable: false },
  ]);
  const places = await db
    .insert(schema.nodes)
    .values([
      { ...node, name: "Start", externalId: "1", position: at(0, 0) },
      { ...node, name: "Remote", externalId: "2", position: at(30_000, 0) },
      { ...node, kind: "summit", name: "No start", externalId: "3", position: at(0, 0) },
    ])
    .returning({ id: schema.nodes.id });
  const [leg] = await db
    .insert(schema.legs)
    .values({
      source: "wanderland",
      externalId: "1",
      kind: "day-tour",
      activity: "hiking",
      title: "Tour",
      lang: "de",
      url: "https://example.org",
      routeType: "traverse",
    })
    .returning({ id: schema.legs.id });
  await db
    .insert(schema.legAccessPoints)
    .values(places.slice(0, 2).map(({ id }) => ({ legId: leg?.id ?? 0, nodeId: id })));
}, 60_000);

afterAll(async () => {
  await client.close();
});

/** A road along the valley, and one back on the other side of the gorge. */
async function* ways(): AsyncGenerator<Line> {
  const way = (...points: [number, number, number][]) =>
    Float64Array.from(points.flatMap(([x, y, elevation]) => [EAST + x, NORTH + y, elevation]));
  yield await Promise.resolve(way([0, 0, 500], [900, 0, 540]));
  yield way([900, 0, 540], [900, 300, 540]);
  yield way([0, 300, 520], [900, 300, 540]);
}

const run = (readWays: () => AsyncIterable<Line>, edition = "2026-02") =>
  runWalks({ withDb: (step) => step(db), readWays, edition, minJunctions: 1 });

it("stores the walks to the stops around each start", async () => {
  expect(await run(ways)).toEqual({ places: 1, reached: 1, walks: 2 });
  const stored = await db
    .select({
      name: schema.nodes.name,
      stop: schema.stopWalks.stopId,
      distance: schema.stopWalks.distanceM,
      ascent: schema.stopWalks.ascentM,
      descent: schema.stopWalks.descentM,
    })
    .from(schema.stopWalks)
    .innerJoin(schema.nodes, eq(schema.nodes.id, schema.stopWalks.nodeId))
    .orderBy(schema.stopWalks.stopId);
  // The position's conversion is within a meter or two.
  expect(stored).toEqual([
    { name: "Start", stop: "across", distance: expect.closeTo(2100, -1) as number, ascent: 40, descent: 20 },
    { name: "Start", stop: "near", distance: expect.closeTo(900, -1) as number, ascent: 40, descent: 0 },
  ]);
});

it("reads the paths again only when a place, a stop or the edition changed", async () => {
  const readWays = vi.fn(ways);
  expect(await run(readWays)).toBeNull();
  expect(readWays).not.toHaveBeenCalled();
  expect(await run(readWays, "2027-02")).toMatchObject({ walks: 2 });
  await db
    .update(schema.stops)
    .set({ position: at(900, 5) })
    .where(eq(schema.stops.id, "near"));
  expect(await run(readWays, "2027-02")).toMatchObject({ walks: 2 });
  expect(readWays).toHaveBeenCalledTimes(2);
});

it("keeps the walks when no paths come", async () => {
  async function* none(): AsyncGenerator<Line> {}
  await expect(run(none, "2028-02")).rejects.toThrow("no paths");
  expect(await db.$count(schema.stopWalks)).toBe(2);
});

it("chooses the stops by the new walks", async () => {
  // Straight across the gorge "across" is the nearest.
  const [start] = await db.select().from(schema.nodes).where(eq(schema.nodes.externalId, "1"));
  expect(start).toMatchObject({ stopId: "near", nextStopIds: ["across"] });
});
