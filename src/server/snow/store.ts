import "server-only";
import { sql } from "drizzle-orm";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { MeasuredSnow, SnowTour } from "@/lib/snow/stations";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { snowMeasurements } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.snow` holds: the version of `snow_measurements` in use. */
export type SnowMeta = VersionMeta;

export function snowMeta(db: Db): Promise<SnowMeta | null> {
  return readVersion(db, "snow");
}

/** The tours that show measured snow, each with its waypoints, near which its stations are looked for. */
export async function snowTours(db: Db): Promise<SnowTour[]> {
  const activities = TOUR_ACTIVITIES.filter((activity) => ACTIVITY_PROFILES[activity].snow?.kind === "need");
  return queryRows<SnowTour>(
    db,
    sql`SELECT l.id AS "legId",
          (SELECT coalesce(json_agg(json_build_object(
                    'id', n.id, 'lon', ST_X(n.position), 'lat', ST_Y(n.position), 'elevationM', n.elevation_m)), '[]')
           FROM nodes n
           WHERE n.id IN (SELECT node_id FROM leg_access_points WHERE leg_id = l.id
                          UNION SELECT node_id FROM leg_points WHERE leg_id = l.id)) AS places
        FROM legs l
        WHERE l.activity IN ${activities}
        ORDER BY l.id`,
  );
}

/** Stores a run's measurements as the new live version. */
export async function saveMeasuredSnow(db: Db, data: MeasuredSnow, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "snow", table: snowMeasurements, lastVersion: snowMeasurements.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(snowMeasurements).values({ version, data });
    },
  );
}

export async function loadMeasuredSnow(db: Db, version: number): Promise<MeasuredSnow | null> {
  const rows = await db
    .select({ data: snowMeasurements.data })
    .from(snowMeasurements)
    .where(sql`${snowMeasurements.version} = ${version}`);
  return rows[0]?.data ?? null;
}
