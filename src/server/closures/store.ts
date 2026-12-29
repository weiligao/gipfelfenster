import "server-only";
import { sql } from "drizzle-orm";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { NoticeTour, TrailClosures } from "@/lib/notices/closures";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { trailClosures } from "@/server/db/schema";
import { saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.closures` holds: the version of `trail_closures` in use. */
export type ClosuresMeta = VersionMeta;

interface Row {
  id: number;
  activity: TourActivity;
  line: { coordinates: [lon: number, lat: number][] } | null;
  waypoints: { name: string; lon: number; lat: number }[];
}

/** The listed tours that use a network with closures: each with its own source's line, as the map shows it, and its waypoints. */
export async function closureTours(db: Db): Promise<NoticeTour[]> {
  const activities = TOUR_ACTIVITIES.filter((activity) => ACTIVITY_PROFILES[activity].closuresOn.length > 0);
  const rows = await queryRows<Row>(
    db,
    sql`SELECT l.id, l.activity,
          (SELECT ST_AsGeoJSON(ST_Force2D(line.line), 6)::json
           FROM leg_lines line WHERE line.leg_id = l.id AND line.source = l.source) AS line,
          (SELECT coalesce(json_agg(json_build_object(
                    'name', n.name, 'lon', ST_X(n.position), 'lat', ST_Y(n.position)) ORDER BY n.id), '[]')
           FROM nodes n
           WHERE n.id IN (SELECT node_id FROM leg_access_points WHERE leg_id = l.id
                          UNION SELECT node_id FROM leg_points WHERE leg_id = l.id)) AS waypoints
        FROM legs l
        WHERE l.activity IN ${activities} AND l.same_as IS NULL
        ORDER BY l.id`,
  );
  return rows.map(({ id, activity, line, waypoints }) => ({
    id,
    networks: ACTIVITY_PROFILES[activity].closuresOn,
    line: line?.coordinates.map(([lon, lat]) => ({ lon, lat })) ?? null,
    waypoints,
  }));
}

/** Stores a run's closures as the new live version. */
export async function saveTrailClosures(db: Db, data: TrailClosures, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "closures", table: trailClosures, lastVersion: trailClosures.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(trailClosures).values({ version, data });
    },
  );
}

export async function loadTrailClosures(db: Db, version: number): Promise<TrailClosures | null> {
  const rows = await db
    .select({ data: trailClosures.data })
    .from(trailClosures)
    .where(sql`${trailClosures.version} = ${version}`);
  return rows[0]?.data ?? null;
}
