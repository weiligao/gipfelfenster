import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { RegionShape } from "@/lib/avalanche/regions";
import { saveAvalancheDays } from "@/server/avalanche/store";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { GET } from "./route";

const appDb = vi.hoisted(() => vi.fn());
vi.mock("@/server/db/client", () => ({ appDb }));

const DAY = "2026-12-15";
const square = (id: string, west: number): RegionShape => ({
  id,
  rings: [
    [
      [west, 46],
      [west + 1, 46],
      [west + 1, 47],
      [west, 46],
    ],
  ],
});
const SHAPES = [square("2224", 8), square("9111", 7)];

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  const regions = { "2224": { name: "Urseren", level: 3, subdivision: "minus", problems: [] } } as const;
  const data = {
    publishedAt: "2026-12-15T07:00:00Z",
    regions: { "2224": { ...regions["2224"], problems: [] } },
    nodeRegions: {},
  };
  await saveAvalancheDays(db, [{ day: DAY, data, shapes: SHAPES }], new Date("2026-12-15T07:15:00Z"));
  // As a version stored before the outlines were.
  await db.insert(schema.avalancheDays).values({ version: 1, day: "2026-12-16", data });
}, 60_000);

afterAll(async () => {
  await client.close();
});

beforeEach(() => {
  appDb.mockReset().mockReturnValue(db);
});

const get = (version: string, day: string) =>
  GET(new NextRequest(`https://example.test/api/avalanche-maps/${version}/${day}`), {
    params: Promise.resolve({ version, day }),
  });

describe("GET /api/avalanche-maps/<version>/<day>", () => {
  it("answers with every region's outline and level, kept by the CDN", async () => {
    const response = await get("1", DAY);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
    expect(await response.json()).toEqual({
      areas: [
        { rings: SHAPES[0]?.rings, level: 3, subdivision: "minus" },
        { rings: SHAPES[1]?.rings, level: null, subdivision: null },
      ],
    });
  });

  it("answers 404, not kept, for a day without a bulletin or without outlines", async () => {
    for (const day of ["2026-12-17", "2026-12-16"]) {
      const response = await get("1", day);
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("answers 404 for an address that can't be one, without asking the database", async () => {
    expect((await get("0", DAY)).status).toBe(404);
    expect((await get("1", "2026-02-31")).status).toBe(404);
    expect(appDb).not.toHaveBeenCalled();
  });
});
