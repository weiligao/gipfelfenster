import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { HutsAbroad } from "@/lib/sources/openstreetmap/huts-abroad";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { readVersion } from "@/server/db/versioned";
import { loadHutsAbroad, runHutsAbroad } from "./huts-abroad";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
const NOW = new Date("2027-01-01T03:47:00Z");

const found = (count: number): HutsAbroad => ({
  huts: Array.from({ length: count }, (_, id) => ({ id: `node/${id}`, name: `Hut ${id}`, lon: 7.5, lat: 45.98 })),
  unnamed: 17,
  official: 8,
});
const run = (huts: HutsAbroad, elevationM: number | null = 2781.4) =>
  runHutsAbroad({
    withDb,
    fetchHuts: async () => huts,
    elevationsOf: async (places) => places.map(() => elevationM),
    now: () => NOW,
  });

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
}, 60_000);

afterAll(async () => {
  await client.close();
});

it("stores the huts for the imports, which fail before the first run", async () => {
  await expect(loadHutsAbroad(db)).rejects.toThrow("No huts abroad yet");
  expect(await run(found(20))).toMatchObject({ version: 1, huts: 20, unnamed: 17, official: 8, removed: [] });
  const huts = await loadHutsAbroad(db);
  expect(huts).toHaveLength(20);
  expect(huts[0]).toMatchObject({ id: "osm-node/0", name: "Hut 0", elevationM: 2781, isUnofficial: true });
  expect(await run(found(19))).toMatchObject({ version: 2, removed: ["Hut 19"] });
});

it("keeps the last run's huts when too few are left or one has no elevation", async () => {
  await expect(run(found(5))).rejects.toThrow("Only 5 huts abroad, 19 before");
  await expect(run(found(20), null)).rejects.toThrow("outside swisstopo's elevation model");
  expect(await loadHutsAbroad(db)).toHaveLength(19);
  expect((await readVersion(db, "huts_abroad"))?.version).toBe(2);
});
