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
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { pointDays, unpackPointDay, type PointHours } from "@/lib/weather/day";
import fixture from "@/lib/weather/fixtures/forecast-2-points.json";
import { MAP_GRID, type ClassMap } from "@/lib/weather/maps";
import type { ForecastPoint } from "@/lib/weather/points";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import { runWeather } from "./run";
import { loadWeatherDay, loadWeatherMap, weatherMeta } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);

const T1 = new Date("2026-12-14T05:00:00Z");
// Saved on 14 December 2026; every place gets the summit's forecast. Open-Meteo's saved hours
// have no rain of their own: all precipitation counts as rain.
// Its apparent temperature stands in for the wind chill; it has no lightning potential.
type SavedHours = Omit<PointHours, "rain" | "temperature" | "wind_chill" | "lightning_potential"> & {
  temperature_2m: (number | null)[];
  apparent_temperature: (number | null)[];
};
const { temperature_2m, apparent_temperature, ...saved } = (fixture[0] as unknown as { hourly: SavedHours }).hourly;
const savedSeries = {
  temperature: temperature_2m,
  wind_chill: apparent_temperature,
  lightning_potential: apparent_temperature.map(() => null),
  rain: saved.precipitation,
};
const hours: PointHours = { ...saved, ...savedSeries };

/** The hours from `time` on, as a run sees them once the files before have expired. */
function from(time: string): PointHours {
  const start = hours.time.indexOf(time);
  const cut = <T>(series: T[]) => series.slice(start);
  return {
    time: cut(hours.time),
    temperature: cut(hours.temperature),
    wind_chill: cut(hours.wind_chill),
    lightning_potential: cut(hours.lightning_potential),
    precipitation: cut(hours.precipitation),
    rain: cut(hours.rain),
    snowfall: cut(hours.snowfall),
    wind_gusts_10m: cut(hours.wind_gusts_10m),
    snow_depth: cut(hours.snow_depth),
    weather_code: cut(hours.weather_code),
  };
}

const PIXELS = MAP_GRID.width * MAP_GRID.height;
/** A map of the day before, one of the day and one of the day after the last. */
const MAPS: ClassMap[] = ["2026-12-13", "2026-12-15", "2026-12-19"].map((day) => ({
  day,
  part: "morning",
  layer: "clouds",
  classes: new Uint8Array(PIXELS).fill(1),
}));

function fakeForecast() {
  const asked: ForecastPoint[][] = [];
  const forecast = vi.fn((points: readonly ForecastPoint[]) => {
    asked.push([...points]);
    return Promise.resolve({ points: points.map(() => hours), maps: MAPS });
  });
  return { forecast, asked };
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
    [route48889, route157754, hike].map((raw) => mapRoute(raw, NO_NAMES, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runWeather", () => {
  it("asks once per place and stores each day from today on per node and window", async () => {
    const { forecast, asked } = fakeForecast();
    const result = await runWeather({ withDb, forecast, today: "2026-12-14", now: () => T1 });
    // 48889: Gruebe and its summit. 157754: two access points and two summits. The hike's
    // access point and summit too: every tour type gets weather.
    expect(result).toEqual({
      version: 1,
      nodes: 9,
      places: 9,
      firstDate: "2026-12-14",
      // The saved forecast ends at 13:00 on the 19th.
      lastDate: "2026-12-18",
      maps: { count: 1, bytes: expect.any(Number) as number },
    });
    expect(asked[0]?.every((point) => point.elevationM !== null && point.elevationM % 50 === 0)).toBe(true);
    expect(await weatherMeta(db)).toMatchObject({ version: 1, firstDate: "2026-12-14", lastDate: "2026-12-18" });

    const day = await loadWeatherDay(db, 1, "2026-12-15", "8-12-16");
    expect(Object.keys(day ?? {})).toHaveLength(9);
    const values = Object.values(day ?? {})[0];
    expect(unpackPointDay(values ?? []).halves).toHaveLength(2);
    expect(await loadWeatherDay(db, 1, "2026-12-13", "8-12-16")).toBeNull();
  });

  it("keeps the previous version for pages still reading it and removes older ones", async () => {
    const { forecast } = fakeForecast();
    await runWeather({ withDb, forecast, today: "2026-12-14", now: () => T1 });
    await runWeather({ withDb, forecast, today: "2026-12-14", now: () => T1 });
    expect((await weatherMeta(db))?.version).toBe(3);
    expect(await loadWeatherDay(db, 2, "2026-12-15", "8-12-16")).not.toBeNull();
    expect(await loadWeatherDay(db, 1, "2026-12-15", "8-12-16")).toBeNull();
  });

  it("stores the maps of the days covered, and removes them with their version", async () => {
    const live = (await weatherMeta(db))?.version ?? 0;
    const map = (version: number, day: string) =>
      loadWeatherMap(db, version, { day, part: "morning", layer: "clouds" });
    expect(
      Buffer.from((await map(live, "2026-12-15")) ?? [])
        .subarray(1, 4)
        .toString(),
    ).toBe("PNG");
    expect(await map(live, "2026-12-13")).toBeNull();
    expect(await map(live, "2026-12-19")).toBeNull();
    expect(await map(live - 1, "2026-12-15")).not.toBeNull();
    expect(await map(live - 2, "2026-12-15")).toBeNull();
  });

  it("keeps today's fresh snow as the run before drew it, when the forecast no longer reaches back", async () => {
    const place = { day: "2026-12-14", part: "day", layer: "freshSnow" } as const;
    const run = (maps: ClassMap[]) =>
      runWeather({
        withDb,
        forecast: (points) => Promise.resolve({ points: points.map(() => hours), maps }),
        today: "2026-12-14",
        now: () => T1,
      });
    const { version } = await run([{ ...place, classes: new Uint8Array(PIXELS).fill(2) }]);
    const drawn = await loadWeatherMap(db, version, place);
    expect(drawn).not.toBeNull();
    expect(await run([])).toMatchObject({ version: version + 1, maps: { count: 1 } });
    expect(await loadWeatherMap(db, version + 1, place)).toEqual(drawn);
  });

  it("takes the rain before today from the run before, and the earlier rain from the day before", async () => {
    const { forecast } = fakeForecast();
    await runWeather({ withDb, forecast, today: "2026-12-14", now: () => T1 });
    const live = (await weatherMeta(db))?.version ?? 0;
    const stored = async (version: number, day: string) =>
      unpackPointDay(Object.values((await loadWeatherDay(db, version, day, "8-12-16")) ?? {})[0] ?? []);
    const before = await stored(live, "2026-12-14");
    expect(before.rainBeforeMm).toEqual(expect.any(Number));

    // The next run reaches back to midnight only: the 24 hours before 08:00 aren't in it.
    const late = from("2026-12-14T00:00");
    expect(pointDays(late, ACTIVITY_PROFILES.skitouring.weather).get("2026-12-14")?.rainBeforeMm).toBeNull();
    await runWeather({
      withDb,
      forecast: (points) => Promise.resolve({ points: points.map(() => late), maps: [] }),
      today: "2026-12-14",
      now: () => T1,
    });
    const today = await stored(live + 1, "2026-12-14");
    expect(today).toMatchObject({ rainBeforeMm: before.rainBeforeMm, freshSnowCm: before.freshSnowCm });
    expect((await stored(live + 1, "2026-12-15")).rainEarlierMm).toBe(today.rainBeforeMm);
    // The same for the ice days: today's from the run before, tomorrow's counted on from today's.
    expect(today.iceDays).toEqual(before.iceDays);
    expect(today.iceDays).not.toBeNull();
  });

  it("stores nothing when the forecast doesn't answer every place", async () => {
    const live = (await weatherMeta(db))?.version;
    const forecast = vi.fn(() => Promise.resolve({ points: [hours], maps: [] }));
    await expect(runWeather({ withDb, forecast, today: "2026-12-14", now: () => T1 })).rejects.toThrow(
      "The forecast has 1 places for 9",
    );
    expect((await weatherMeta(db))?.version).toBe(live);
  });
});
