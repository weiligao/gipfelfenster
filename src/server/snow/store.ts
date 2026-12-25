import "server-only";
import { sql } from "drizzle-orm";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { SAMPLE_KM, type MeasuredSnow, type SnowPlace, type SnowTour } from "@/lib/snow/stations";
import { samplesAlong } from "@/lib/tours/line";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { snowMeasurements } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.snow` holds: the version of `snow_measurements` in use. */
export type SnowMeta = VersionMeta;

export function snowMeta(db: Db): Promise<SnowMeta | null> {
  return readVersion(db, "snow");
}

/**
 * The tours that show measured snow, each with the places its stations are looked for: along its
 * line, or its waypoints when it has no line or one without elevations.
 */
export async function snowTours(db: Db): Promise<SnowTour[]> {
  const activities = TOUR_ACTIVITIES.filter((activity) => ACTIVITY_PROFILES[activity].snow?.kind === "need");
  const rows = await queryRows<{ legId: number; line: string | null; waypoints: SnowPlace[] }>(
    db,
    sql`SELECT l.id AS "legId", ST_AsGeoJSON(ll.line, 5) AS line,
          (SELECT coalesce(json_agg(json_build_object(
                    'lon', ST_X(n.position), 'lat', ST_Y(n.position), 'elevationM', n.elevation_m)), '[]')
           FROM nodes n
           WHERE n.id IN (SELECT node_id FROM leg_access_points WHERE leg_id = l.id
                          UNION SELECT node_id FROM leg_points WHERE leg_id = l.id)) AS waypoints
        FROM legs l LEFT JOIN leg_lines ll ON ll.leg_id = l.id AND ll.has_elevation
        WHERE l.activity IN ${activities}
        ORDER BY l.id`,
  );
  return rows.map(({ legId, line, waypoints }) => {
    if (line === null) {
      return { legId, places: waypoints };
    }
    const { coordinates } = JSON.parse(line) as { coordinates: [number, number, number][] };
    const points = coordinates.map(([lon, lat, elevationM]) => ({ lon, lat, elevationM }));
    return { legId, places: samplesAlong(points, SAMPLE_KM) };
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
