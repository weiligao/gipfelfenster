import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fixtures from "@/lib/sources/astra-closures/fixtures/closures-2026-12-28.json";
import type { TrailNetwork } from "@/lib/notices/closures";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { readVersion } from "@/server/db/versioned";
import type { ClosureClient } from "@/server/sources/astra-closures/client";
import { seedSample } from "@/server/tours/sample";
import { runClosures } from "./run";
import { closureTours, loadTrailClosures } from "./store";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
const NOW = new Date("2026-12-28T05:10:00Z");

/** The Furka Bike's first part as a closed stretch of `network`, besides the fixture's. */
async function closedOnFurkaBike(network: TrailNetwork): Promise<ClosureClient> {
  const bike = (await closureTours(db)).find(({ networks, line }) => networks.includes("mountain-bike") && line);
  const coordinates = (bike?.line ?? []).slice(0, 20).map(({ lon, lat }) => [lon, lat]);
  const [first] = fixtures.hiking;
  const closed = { ...first, featureId: 1, geometry: { type: "LineString", coordinates } };
  return { features: async (layer) => (layer === network ? [...fixtures[layer], closed] : fixtures[layer]) };
}

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, NOW, "2026-12-28");
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runClosures", () => {
  it("stores the closures on a tour, with the stretch they share", async () => {
    const result = await runClosures({ withDb, client: await closedOnFurkaBike("hiking"), now: () => NOW });
    expect(result).toMatchObject({ closures: 7, used: 1 });
    expect(await readVersion(db, "closures")).toEqual({ version: result.version, computedAt: NOW.toISOString() });
    const data = await loadTrailClosures(db, result.version);
    expect(Object.keys(data?.closures ?? {})).toEqual(["hiking:1"]);
    const [[part] = []] = Object.values(data?.tours ?? {});
    expect(part?.stretches[0]?.fromKm).toBe(0);
    expect(part?.stretches[0]?.line.length).toBeGreaterThan(1);
  });

  it("has the closures on cycling routes, such as a pass road, on a mountain bike tour", async () => {
    const { version } = await runClosures({ withDb, client: await closedOnFurkaBike("cycling"), now: () => NOW });
    const data = await loadTrailClosures(db, version);
    expect(Object.keys(data?.closures ?? {})).toEqual(["cycling:1"]);
  });

  it("doesn't look at ski and snowshoe tours", async () => {
    const activities = await db.select({ id: schema.legs.id, activity: schema.legs.activity }).from(schema.legs);
    const checked = new Set((await closureTours(db)).map(({ id }) => id));
    const types = new Set(activities.filter(({ id }) => checked.has(id)).map(({ activity }) => activity));
    expect(types).toContain("hiking");
    expect(types).toContain("winter_hiking");
    expect(types).not.toContain("skitouring");
    expect(types).not.toContain("snowshoeing");
  });

  it("fails without changing anything when a request fails or a network has no closures", async () => {
    const before = await readVersion(db, "closures");
    const failing: ClosureClient = { features: () => Promise.reject(new Error("down")) };
    await expect(runClosures({ withDb, client: failing })).rejects.toThrow("down");
    const empty: ClosureClient = { features: async (network) => (network === "hiking" ? fixtures.hiking : []) };
    await expect(runClosures({ withDb, client: empty })).rejects.toThrow("No closures");
    expect(await readVersion(db, "closures")).toEqual(before);
  });
});
