import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TourLine } from "@/lib/tours/line-tiles";
import { queryRows, type Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { seedSample } from "@/server/tours/sample";
import { GET } from "./route";

const appDb = vi.hoisted(() => vi.fn());
vi.mock("@/server/db/client", () => ({ appDb }));

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, new Date("2026-12-14T03:00:00Z"), "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
});

beforeEach(() => {
  appDb.mockReset().mockReturnValue(db);
});

const get = (activity: string, x: string, y: string) =>
  GET(new NextRequest(`https://example.test/api/tours/lines/${activity}/${x}/${y}`), {
    params: Promise.resolve({ activity, x, y }),
  });
const linesIn = async (activity: string, x: string, y: string) =>
  ((await (await get(activity, x, y)).json()) as { lines: TourLine[] }).lines;

/** The sample's Furka Bike, near Andermatt. */
async function furkaBike(): Promise<number> {
  const [row] = await queryRows<{ id: number }>(
    db,
    sql`SELECT id FROM legs WHERE source = 'mountainbikeland' AND external_id = '409-0-out'`,
  );
  return row?.id ?? -1;
}

describe("GET /api/tours/lines/<activity>/<x>/<y>", () => {
  it("has the activity's lines in the tile, without elevations, kept by the CDN for a day", async () => {
    const response = await get("mountain-bike-tour", "536", "361");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
    const { lines } = (await response.json()) as { lines: TourLine[] };
    const id = await furkaBike();
    const line = lines.find((other) => other.id === id)?.line ?? [];
    expect(line.length).toBeGreaterThan(1);
    for (const vertex of line) {
      expect(vertex).toHaveLength(2);
    }
    expect((await linesIn("ski-tour", "536", "361")).map((other) => other.id)).not.toContain(id);
  });

  it("has no lines in a tile without tours", async () => {
    expect(await linesIn("mountain-bike-tour", "528", "356")).toEqual([]);
  });

  it("leaves out a tour that is listed under another one", async () => {
    const id = await furkaBike();
    await db.execute(sql`UPDATE legs SET same_as = (SELECT min(id) FROM legs WHERE id <> ${id}) WHERE id = ${id}`);
    try {
      expect((await linesIn("mountain-bike-tour", "536", "361")).map((line) => line.id)).not.toContain(id);
    } finally {
      await db.execute(sql`UPDATE legs SET same_as = NULL WHERE id = ${id}`);
    }
  });

  it("answers 404 for an unknown activity or a tile outside Switzerland, without asking the database", async () => {
    for (const [activity, x, y] of [
      ["skitouring", "536", "361"],
      ["ski-tour", "527", "361"],
      ["ski-tour", "536", "366"],
      ["ski-tour", "0536", "361"],
      ["ski-tour", "abc", "361"],
    ] as const) {
      const response = await get(activity, x, y);
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(appDb).not.toHaveBeenCalled();
  });
});
