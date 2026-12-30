import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAP_LAYERS, MAP_GRID } from "@/lib/weather/maps";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { classPng } from "@/server/weather/png";
import { saveWeatherDays } from "@/server/weather/store";
import { GET } from "./route";

const appDb = vi.hoisted(() => vi.fn());
vi.mock("@/server/db/client", () => ({ appDb }));

const DAY = "2026-12-15";
const PNG = classPng(new Uint8Array(MAP_GRID.width * MAP_GRID.height), MAP_LAYERS.clouds.colors);

let client: PGlite;
let db: Db;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await saveWeatherDays(
    db,
    { days: [], maps: [{ day: DAY, part: "morning", layer: "clouds", data: PNG }] },
    { firstDate: DAY, lastDate: DAY },
    new Date("2026-12-14T05:00:00Z"),
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

beforeEach(() => {
  appDb.mockReset().mockReturnValue(db);
});

const get = (version: string, day: string, part: string, layer: string) =>
  GET(new NextRequest(`https://example.test/api/weather-maps/${version}/${day}/${part}/${layer}`), {
    params: Promise.resolve({ version, day, part, layer }),
  });

describe("GET /api/weather-maps/<version>/<day>/<part>/<layer>", () => {
  it("answers with the picture, kept by the CDN", async () => {
    const response = await get("1", DAY, "morning", "clouds");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=86400");
    expect(Buffer.from(await response.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("answers 404, not kept, for a map there isn't", async () => {
    for (const [version, part] of [
      ["2", "morning"],
      ["1", "afternoon"],
    ] as const) {
      const response = await get(version, DAY, part, "clouds");
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });

  it("answers 404 for an address that can't be one, without asking the database", async () => {
    for (const [version, day, part, layer] of [
      ["0", DAY, "morning", "clouds"],
      ["99999999999", DAY, "morning", "clouds"],
      ["1", "2026-02-31", "morning", "clouds"],
      ["1", "tomorrow", "morning", "clouds"],
      ["1", DAY, "night", "clouds"],
      ["1", DAY, "morning", "wind"],
    ] as const) {
      expect((await get(version, day, part, layer)).status).toBe(404);
    }
    expect(appDb).not.toHaveBeenCalled();
  });
});
