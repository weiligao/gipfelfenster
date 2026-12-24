import "server-only";
import { sql } from "drizzle-orm";
import type { WeatherNode } from "@/lib/weather/points";
import { queryRows, type Db } from "@/server/db/query";
import { weatherDays } from "@/server/db/schema";
import { readVersion, saveVersion, type DatedVersionMeta } from "@/server/db/versioned";

/** What `meta.weather` holds: the version of `weather_days` in use and what it covers. */
export type WeatherMeta = DatedVersionMeta;

export interface WeatherDayRecord {
  day: string;
  window: string;
  data: Record<string, (number | null)[]>;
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

/** Where the forecast is read: the waypoints, and the places along the tours' lines far from them. */
export async function weatherNodes(db: Db): Promise<WeatherNode[]> {
  const along = await queryRows<WeatherNode>(
    db,
    sql`SELECT n.id, ST_X(n.position) AS lon, ST_Y(n.position) AS lat, n.elevation_m AS "elevationM"
        FROM nodes n
        WHERE EXISTS (SELECT 1 FROM leg_route_points lrp WHERE lrp.node_id = n.id)
        ORDER BY n.id`,
  );
  return [...(await waypointNodes(db)), ...along];
}

export function weatherMeta(db: Db): Promise<WeatherMeta | null> {
  return readVersion(db, "weather");
}

/** Stores a run's days as the new live version. */
export async function saveWeatherDays(
  db: Db,
  days: readonly WeatherDayRecord[],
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
