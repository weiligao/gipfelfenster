import "server-only";
import { sql } from "drizzle-orm";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import type { WeatherNode } from "@/lib/weather/points";
import { setMeta } from "@/server/db/meta";
import { queryRows, type Db } from "@/server/db/query";
import { meta, weatherDays } from "@/server/db/schema";

/** What `meta.weather` holds: the version of `weather_days` in use and what it covers. */
export interface WeatherMeta {
  version: number;
  computedAt: string;
  /** First and last date with a forecast, YYYY-MM-DD. */
  firstDate: string;
  lastDate: string;
}

export interface WeatherDayRecord {
  day: string;
  window: string;
  data: Record<string, (number | null)[]>;
}

/** Every access point, summit, pass and hut a tour of one of these types uses. */
export async function weatherNodes(
  db: Db,
  activities: readonly TourActivity[] = TOUR_ACTIVITIES,
): Promise<WeatherNode[]> {
  const types = sql.join(
    activities.map((activity) => sql`${activity}`),
    sql`, `,
  );
  return queryRows<WeatherNode>(
    db,
    sql`SELECT n.id, ST_X(n.position) AS lon, ST_Y(n.position) AS lat, n.elevation_m AS "elevationM"
        FROM nodes n
        WHERE EXISTS (SELECT 1 FROM leg_access_points lap JOIN legs l ON l.id = lap.leg_id
                      WHERE lap.node_id = n.id AND l.activity IN (${types}))
           OR EXISTS (SELECT 1 FROM leg_points lp JOIN legs l ON l.id = lp.leg_id
                      WHERE lp.node_id = n.id AND l.activity IN (${types}))
        ORDER BY n.id`,
  );
}

export async function weatherMeta(db: Db): Promise<WeatherMeta | null> {
  const rows = await db
    .select({ value: meta.value })
    .from(meta)
    .where(sql`${meta.key} = 'weather'`);
  return (rows[0]?.value as WeatherMeta | undefined) ?? null;
}

/**
 * Stores a run's days under a new version and switches to it in one transaction, then
 * removes the versions before the previous one (as `saveTravelRows` in
 * src/server/travel/store.ts does, for the same reason).
 */
export async function saveWeatherDays(
  db: Db,
  days: readonly WeatherDayRecord[],
  covered: Pick<WeatherMeta, "firstDate" | "lastDate">,
  now: Date,
): Promise<number> {
  return db.transaction(async (tx) => {
    const version = ((await weatherMeta(tx))?.version ?? 0) + 1;
    for (const day of days) {
      await tx.insert(weatherDays).values({ ...day, version });
    }
    const value: WeatherMeta = { version, computedAt: now.toISOString(), ...covered };
    await setMeta(tx, "weather", value, now);
    await tx.delete(weatherDays).where(sql`${weatherDays.version} < ${version - 1}`);
    return version;
  });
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
