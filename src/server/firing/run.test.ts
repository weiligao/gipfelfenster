import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fixture from "@/lib/sources/vbs-firing/fixtures/zones-2026-12-28.json";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { readVersion } from "@/server/db/versioned";
import { seedSample } from "@/server/tours/sample";
import { runFiring } from "./run";
import { loadFiringNotices } from "./store";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
const NOW = new Date("2026-12-28T05:10:00Z");

/** The first zone of the fixture, moved over central Switzerland. */
const [first] = fixture;
const ring = [
  [8.3, 46.5],
  [8.7, 46.5],
  [8.7, 46.7],
  [8.3, 46.7],
  [8.3, 46.5],
];
const onTours = { ...first, featureId: "on-tours", geometry: { type: "MultiPolygon", coordinates: [[ring]] } };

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

describe("runFiring", () => {
  it("stores the zones on a tour, of every type of tour", async () => {
    const fetchZones = async () => [...fixture, onTours];
    const result = await runFiring({ withDb, fetchZones, now: () => NOW });
    expect(result).toMatchObject({ zones: 5, active: 3, used: 1, until: "2027-01-06" });
    expect(result.matched).toBeGreaterThan(1);
    expect(result.affected).toBe(result.matched);
    expect(await readVersion(db, "firing")).toEqual({ version: result.version, computedAt: NOW.toISOString() });
    const data = await loadFiringNotices(db, result.version);
    expect(Object.keys(data?.zones ?? {})).toEqual(["on-tours"]);
    const legs = await db.select({ id: schema.legs.id, activity: schema.legs.activity }).from(schema.legs);
    const types = new Set(legs.filter(({ id }) => data?.tours[String(id)]).map(({ activity }) => activity));
    expect(types).toContain("skitouring");
    expect(types).toContain("mountain_biking");
  });

  it("fails without changing anything when the request fails or returns nothing", async () => {
    const before = await readVersion(db, "firing");
    await expect(runFiring({ withDb, fetchZones: () => Promise.reject(new Error("down")) })).rejects.toThrow("down");
    await expect(runFiring({ withDb, fetchZones: async () => [] })).rejects.toThrow("No days");
    expect(await readVersion(db, "firing")).toEqual(before);
  });
});
