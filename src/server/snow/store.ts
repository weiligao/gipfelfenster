import "server-only";
import { sql } from "drizzle-orm";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { MeasuredSnow, SnowLine } from "@/lib/snow/stations";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { snowMeasurements } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.snow` holds: the version of `snow_measurements` in use. */
export type SnowMeta = VersionMeta;

export function snowMeta(db: Db): Promise<SnowMeta | null> {
  return readVersion(db, "snow");
}

/** The lines with elevations of the tours that show measured snow, each with the tour's waypoints. */
export async function snowLines(db: Db): Promise<SnowLine[]> {
  const activities = TOUR_ACTIVITIES.filter((activity) => ACTIVITY_PROFILES[activity].snow?.kind === "need");
  const rows = await queryRows<{ legId: number; line: string; nodeIds: number[] }>(
    db,
    sql`SELECT ll.leg_id AS "legId", ST_AsGeoJSON(ll.line, 5) AS line,
          ARRAY(SELECT node_id FROM leg_access_points WHERE leg_id = ll.leg_id
                UNION SELECT node_id FROM leg_points WHERE leg_id = ll.leg_id) AS "nodeIds"
        FROM leg_lines ll JOIN legs l ON l.id = ll.leg_id
        WHERE ll.has_elevation AND l.activity IN ${activities}
        ORDER BY ll.leg_id`,
  );
  return rows.map(({ legId, line, nodeIds }) => {
    const { coordinates } = JSON.parse(line) as { coordinates: [number, number, number][] };
    return { legId, line: coordinates.map(([lon, lat, elevationM]) => ({ lon, lat, elevationM })), nodeIds };
  });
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
