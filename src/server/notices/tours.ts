import "server-only";
import { sql } from "drizzle-orm";
import type { NoticeTour } from "@/lib/notices/tour";
import type { TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";

interface Row {
  id: number;
  activity: TourActivity;
  line: { coordinates: [lon: number, lat: number][] } | null;
  waypoints: { name: string; lon: number; lat: number }[];
}

/** The listed tours of these types: each with its own source's line, as the map shows it, and its waypoints. */
export async function noticeTours(
  db: Db,
  activities: readonly TourActivity[],
): Promise<(NoticeTour & { activity: TourActivity })[]> {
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
  return rows.map(({ line, ...tour }) => ({
    ...tour,
    line: line?.coordinates.map(([lon, lat]) => ({ lon, lat })) ?? null,
  }));
}
