import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import hike from "@/lib/sources/camptocamp/fixtures/route-1944951.json";
import fixture from "@/lib/sources/open-meteo/fixtures/forecast-2-points.json";
import { parseForecast, type ForecastPoint, type PointHours } from "@/lib/sources/open-meteo/forecast";
import { unpackPointDay } from "@/lib/weather/day";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import type { OpenMeteoClient } from "@/server/sources/open-meteo/client";
import { runWeather } from "./run";
import { loadWeatherDay, weatherMeta, weatherNodes } from "./store";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);

const T1 = new Date("2026-12-14T05:00:00Z");
// Saved on 14 December 2026; every place gets the summit's forecast.
const [hours] = parseForecast(fixture, 2) as [PointHours, PointHours];

function fakeOpenMeteo() {
  const asked: ForecastPoint[][] = [];
  const openMeteo: OpenMeteoClient = {
    forecast: vi.fn((points: readonly ForecastPoint[]) => {
      asked.push([...points]);
      return Promise.resolve(points.map(() => hours));
    }),
  };
  return { openMeteo, asked };
}

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  // Stops near the access points, so the routes become tours.
  await replaceStops(
    db,
    [
      { id: "8501001", name: "Gruebe", lon: 7.4854, lat: 46.5185 },
      { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 },
      { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 },
      { id: "8577001", name: "Les Cases", lon: 6.998, lat: 46.456 },
    ],
    T1,
  );
  await writeDayTours(
    db,
    [route48889, route157754, hike].map((raw) => mapRoute(raw, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runWeather", () => {
  it("asks once per place and stores each day from today on per node and window", async () => {
    const { openMeteo, asked } = fakeOpenMeteo();
    const result = await runWeather({ withDb, client: openMeteo, today: "2026-12-14", maxPlaces: 100, now: () => T1 });
    // 48889: Gruebe and its summit. 157754: two access points and two summits. Not the hike's
    // access point and summit: the search doesn't offer hikes yet.
    expect(result).toEqual({
      version: 1,
      nodes: 7,
      places: 7,
      requests: 1,
      firstDate: "2026-12-14",
      // The saved forecast ends at 13:00 on the 19th.
      lastDate: "2026-12-18",
    });
    expect(asked[0]?.every((point) => point.elevationM !== null && point.elevationM % 50 === 0)).toBe(true);
    expect(await weatherMeta(db)).toMatchObject({ version: 1, firstDate: "2026-12-14", lastDate: "2026-12-18" });

    const day = await loadWeatherDay(db, 1, "2026-12-15", "8-12-16");
    expect(Object.keys(day ?? {})).toHaveLength(7);
    const values = Object.values(day ?? {})[0];
    expect(unpackPointDay(values ?? []).halves).toHaveLength(2);
    expect(await loadWeatherDay(db, 1, "2026-12-13", "8-12-16")).toBeNull();
  });

  it("finds the points of every tour type, or of the types asked for", async () => {
    expect(await weatherNodes(db)).toHaveLength(9);
    expect(await weatherNodes(db, ["hiking"])).toHaveLength(2);
    expect(await weatherNodes(db, ["skitouring", "snowshoeing"])).toHaveLength(7);
  });

  it("keeps the previous version for pages still reading it and removes older ones", async () => {
    const { openMeteo } = fakeOpenMeteo();
    await runWeather({ withDb, client: openMeteo, today: "2026-12-14", maxPlaces: 100, now: () => T1 });
    await runWeather({ withDb, client: openMeteo, today: "2026-12-14", maxPlaces: 100, now: () => T1 });
    expect((await weatherMeta(db))?.version).toBe(3);
    expect(await loadWeatherDay(db, 2, "2026-12-15", "8-12-16")).not.toBeNull();
    expect(await loadWeatherDay(db, 1, "2026-12-15", "8-12-16")).toBeNull();
  });

  it("asks for nothing when a run would go over its budget", async () => {
    const { openMeteo } = fakeOpenMeteo();
    await expect(
      runWeather({ withDb, client: openMeteo, today: "2026-12-14", maxPlaces: 5, now: () => T1 }),
    ).rejects.toThrow("7 places is more than the 5");
    expect(openMeteo.forecast).not.toHaveBeenCalled();
  });
});
