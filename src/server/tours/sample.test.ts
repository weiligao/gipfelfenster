import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filterTours } from "@/lib/tours/filter";
import { parseTourSearch } from "@/lib/tour-search";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTours } from "./load";
import { seedLocalSample } from "./sample";

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedLocalSample(db, "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("seedLocalSample", () => {
  it("fills two pages of hikes, each tour once", async () => {
    const hikes = await loadTours(db, "hiking");
    expect(hikes).toHaveLength(22);
    expect(new Set(hikes.map((tour) => tour.title)).size).toBe(22);
    const search = parseTourSearch({ activity: "hike" });
    expect(
      filterTours(hikes, search, {
        travel: null,
        weather: null,
        avalanche: null,
        snow: null,
        reports: null,
        closures: null,
        firing: null,
        links: null,
      }).pages,
    ).toBe(2);
  });

  it("leaves the other tour types as they are", async () => {
    expect(await loadTours(db, "skitouring")).toHaveLength(4);
    expect(await loadTours(db, "snowshoeing")).toHaveLength(6);
    expect(await loadTours(db, "winter_hiking")).toHaveLength(1);
    expect(await loadTours(db, "cross_country_skiing")).toHaveLength(1);
  });

  it("loads again over itself, as each run of the browser tests does", async () => {
    const activities = ["hiking", "skitouring", "snowshoeing", "winter_hiking", "cross_country_skiing"] as const;
    const load = () => Promise.all(activities.map((activity) => loadTours(db, activity)));
    const before = await load();
    await seedLocalSample(db, "2026-12-14");
    expect(await load()).toEqual(before);
  }, 60_000);
});
