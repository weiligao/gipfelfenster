import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setMeta } from "./db/meta";
import type { Db } from "./db/query";
import * as schema from "./db/schema";
import { travelMeta } from "./travel/store";
import { liveVersions } from "./versions";

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("liveVersions", () => {
  it("is null for every job before its first run", async () => {
    await expect(liveVersions(db)).resolves.toEqual({
      tours: null,
      travel: null,
      weather: null,
      avalanche: null,
      snow: null,
      reports: null,
      closures: null,
      firing: null,
      wildlife: null,
      links: null,
      walks: null,
    });
  });

  it("reads every version at once, as each job's own reader does", async () => {
    const travel = {
      version: 3,
      computedAt: "2026-12-14T02:00:00.000Z",
      firstDate: "2026-12-14",
      lastDate: "2026-12-27",
    };
    const snow = { version: 4, computedAt: "2026-12-14T07:15:00.000Z" };
    await setMeta(db, "tours", { routes: 1 }, new Date("2026-12-14T03:00:00Z"));
    await setMeta(db, "travel", travel, new Date("2026-12-14T02:00:00Z"));
    await setMeta(db, "snow", snow, new Date("2026-12-14T07:15:00Z"));

    const versions = await liveVersions(db);
    expect(versions).toEqual({
      tours: "2026-12-14T03:00:00.000Z",
      travel,
      weather: null,
      avalanche: null,
      snow,
      reports: null,
      closures: null,
      firing: null,
      wildlife: null,
      links: null,
      walks: null,
    });
    expect(versions.travel).toEqual(await travelMeta(db));
  });
});
