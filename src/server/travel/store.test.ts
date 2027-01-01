import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setMeta } from "@/server/db/meta";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTravelDay, saveTravelRows, travelMeta } from "./store";

const ORIGIN = "8503000";
const NOW = new Date("2027-01-10T03:00:00Z");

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

beforeEach(async () => {
  await db.delete(schema.travelRows);
  await db.delete(schema.meta);
});

/** Both directions of one day, valid from `version` through `lastVersion`; `byte` marks the data. */
async function storeDay(serviceDate: string, version: number, lastVersion: number, byte: number) {
  for (const direction of ["out", "back"] as const) {
    await db
      .insert(schema.travelRows)
      .values({ origin: ORIGIN, serviceDate, direction, version, lastVersion, data: new Uint8Array([byte]) });
  }
}

const encoded = (byte: number) => Buffer.from([byte]).toString("base64");

describe("loadTravelDay", () => {
  it("reads a row in every version from its first through its last", async () => {
    await storeDay("2027-01-10", 3, 5, 7);
    const day = (version: number) => loadTravelDay(db, version, ORIGIN, "2027-01-10", "");
    expect(await day(2)).toBeNull();
    for (const version of [3, 4, 5]) {
      expect(await day(version)).toEqual({ out: encoded(7), back: encoded(7) });
    }
    expect(await day(6)).toBeNull();
  });
});

describe("saveTravelRows", () => {
  it("keeps what the previous version still reads and removes the rest", async () => {
    // Version 2 is live: 10.01. comes from version 1 and is shared with 2; 11.01. was
    // recomputed for version 2, so its version-1 row is read by nobody once 3 is written.
    await setMeta(db, "travel", { version: 2, computedAt: NOW.toISOString() }, NOW);
    await storeDay("2027-01-10", 1, 2, 1);
    await storeDay("2027-01-11", 1, 1, 2);
    await storeDay("2027-01-11", 2, 2, 3);

    const version = await saveTravelRows(
      db,
      [{ origin: ORIGIN, serviceDate: "2027-01-12", direction: "out", data: new Uint8Array([4]) }],
      { firstDate: "2027-01-10", lastDate: "2027-01-12" },
      NOW,
    );

    expect(version).toBe(3);
    expect((await travelMeta(db))?.version).toBe(3);
    // Pages still on version 2 read the same days as before.
    expect(await loadTravelDay(db, 2, ORIGIN, "2027-01-10", "")).toEqual({ out: encoded(1), back: encoded(1) });
    expect(await loadTravelDay(db, 2, ORIGIN, "2027-01-11", "")).toEqual({ out: encoded(3), back: encoded(3) });
    const rows = await db
      .select({
        date: schema.travelRows.serviceDate,
        version: schema.travelRows.version,
        last: schema.travelRows.lastVersion,
      })
      .from(schema.travelRows)
      .orderBy(schema.travelRows.serviceDate, schema.travelRows.version, schema.travelRows.direction);
    expect(rows).toEqual([
      { date: "2027-01-10", version: 1, last: 2 },
      { date: "2027-01-10", version: 1, last: 2 },
      { date: "2027-01-11", version: 2, last: 2 },
      { date: "2027-01-11", version: 2, last: 2 },
      { date: "2027-01-12", version: 3, last: 3 },
    ]);
  });

  it("needs room for two versions only, however many runs replace every day", async () => {
    const day = randomBytes(500_000);
    const save = () =>
      saveTravelRows(
        db,
        [{ origin: ORIGIN, serviceDate: "2027-01-10", direction: "out", data: day }],
        { firstDate: "2027-01-10", lastDate: "2027-01-10" },
        NOW,
      );
    const size = async () => {
      const [row] = await queryRows<{ bytes: string }>(db, sql`SELECT pg_total_relation_size('travel_rows') AS bytes`);
      return Number(row?.bytes);
    };
    await save();
    await save();
    const two = await size();
    for (let run = 3; run <= 5; run++) {
      await save();
    }
    expect((await size()) / two).toBeLessThan(1.2);
  });
});
