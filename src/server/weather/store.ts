import "server-only";
import { and, eq, lt, sql } from "drizzle-orm";
import type { MapPlace } from "@/lib/weather/maps";
import type { WeatherNode } from "@/lib/weather/points";
import { queryRows, type Db } from "@/server/db/query";
import { weatherDays, weatherMaps } from "@/server/db/schema";
import { readVersion, saveVersion, type DatedVersionMeta } from "@/server/db/versioned";

/** What `meta.weather` holds: the version of `weather_days` in use and what it covers. */
export type WeatherMeta = DatedVersionMeta;

export interface WeatherDayRecord {
  day: string;
  window: string;
  data: Record<string, (number | null)[]>;
}

/** A picture of the map as stored: a PNG. */
export interface WeatherMapRecord extends MapPlace {
  data: Uint8Array;
}

/** Every waypoint of a tour (access point, summit, pass, hut, crag, waterfall), of every tour type. */
export async function waypointNodes(db: Db): Promise<WeatherNode[]> {
  return queryRows<WeatherNode>(
    db,
    sql`SELECT n.id, ST_X(n.position) AS lon, ST_Y(n.position) AS lat, n.elevation_m AS "elevationM"
        FROM nodes n
        WHERE EXISTS (SELECT 1 FROM leg_access_points lap WHERE lap.node_id = n.id)
           OR EXISTS (SELECT 1 FROM leg_points lp WHERE lp.node_id = n.id)
        ORDER BY n.id`,
  );
}

export function weatherMeta(db: Db): Promise<WeatherMeta | null> {
  return readVersion(db, "weather");
}

/** Stores a run's days and maps as the new live version. */
export async function saveWeatherDays(
  db: Db,
  { days, maps }: { days: readonly WeatherDayRecord[]; maps: readonly WeatherMapRecord[] },
  covered: Pick<WeatherMeta, "firstDate" | "lastDate">,
  now: Date,
): Promise<number> {
  return saveVersion(
    db,
    { key: "weather", table: weatherDays, lastVersion: weatherDays.version, covered, now },
    async (tx, version) => {
      for (const day of days) {
        await tx.insert(weatherDays).values({ ...day, version });
      }
      // Like the days, those of the version replaced stay until the next run.
      await tx.delete(weatherMaps).where(lt(weatherMaps.version, version - 1));
      for (const map of maps) {
        await tx.insert(weatherMaps).values({ ...map, version });
      }
    },
  );
}

/** Node id → the day's values in their stored form, for one date and window; null when there are none. */
export async function loadWeatherDay(
  db: Db,
  version: number,
  day: string,
  window: string,
): Promise<Record<string, (number | null)[]> | null> {
  const rows = await db
    .select({ data: weatherDays.data })
    .from(weatherDays)
    .where(
      sql`${weatherDays.version} = ${version} AND ${weatherDays.day} = ${day} AND ${weatherDays.window} = ${window}`,
    );
  return rows[0]?.data ?? null;
}

/** A map's PNG, or null when that version has none. */
export async function loadWeatherMap(
  db: Db,
  version: number,
  { day, half, layer }: MapPlace,
): Promise<Uint8Array | null> {
  const rows = await db
    .select({ data: weatherMaps.data })
    .from(weatherMaps)
    .where(
      and(
        eq(weatherMaps.version, version),
        eq(weatherMaps.day, day),
        eq(weatherMaps.half, half),
        eq(weatherMaps.layer, layer),
      ),
    );
  return rows[0]?.data ?? null;
}
