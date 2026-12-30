import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WildlifeZone } from "@/lib/notices/wildlife";
import reserves from "@/lib/sources/bafu-zones/fixtures/reserves-2026-12-29.json";
import restZones from "@/lib/sources/bafu-zones/fixtures/rest-zones-2026-12-29.json";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { readVersion } from "@/server/db/versioned";
import { seedSample } from "@/server/tours/sample";
import { runWildlife } from "./run";
import { loadWildlifeZones } from "./store";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
const NOW = new Date("2026-12-29T04:50:00Z");

/** The first zone, moved over central Switzerland: both tours on snow and hikes lead through it. */
const ring = [
  [8.3, 46.5],
  [8.7, 46.5],
  [8.7, 46.75],
  [8.3, 46.75],
  [8.3, 46.5],
];
const onTours = { ...restZones[0], featureId: 1, geometry: { type: "MultiPolygon", coordinates: [[ring]] } };
const LAYERS: Record<WildlifeZone["kind"], unknown[]> = { "rest-zone": [...restZones, onTours], reserve: reserves };

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, NOW, "2026-12-29");
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runWildlife", () => {
  it("stores the zones on tours on snow, and no other type of tour", async () => {
    const result = await runWildlife({ withDb, fetchZones: async (kind) => LAYERS[kind], now: () => NOW });
    expect(result).toMatchObject({ restZones: 5, leftOut: 0, reserves: 1, used: 1, inWords: 1 });
    expect(result.tours.map(({ activity }) => activity).toSorted()).toEqual([
      "cross_country_skiing",
      "skitouring",
      "snowshoeing",
      "winter_hiking",
    ]);
    expect(await readVersion(db, "wildlife")).toEqual({ version: result.version, computedAt: NOW.toISOString() });
    const data = await loadWildlifeZones(db, result.version);
    expect(Object.keys(data?.zones ?? {})).toEqual(["rest-zone:1"]);
    const legs = await db.select({ id: schema.legs.id, activity: schema.legs.activity }).from(schema.legs);
    const types = new Set(legs.filter(({ id }) => data?.tours[String(id)]).map(({ activity }) => activity));
    expect(types).toContain("skitouring");
    expect(types).not.toContain("hiking");
  });

  it("fails without changing anything when a layer can't be read or is empty", async () => {
    const before = await readVersion(db, "wildlife");
    const down = () => Promise.reject(new Error("down"));
    await expect(runWildlife({ withDb, fetchZones: down })).rejects.toThrow("down");
    const withoutReserves = async (kind: WildlifeZone["kind"]) => (kind === "reserve" ? [] : restZones);
    await expect(runWildlife({ withDb, fetchZones: withoutReserves })).rejects.toThrow("No areas");
    expect(await readVersion(db, "wildlife")).toEqual(before);
  });
});
