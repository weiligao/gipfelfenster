import "server-only";
import { sql } from "drizzle-orm";
import type { LonLat } from "@/lib/geo";
import { sameTours, type ComparableLeg } from "@/lib/tours/same-tour";
import type { TourSource } from "@/lib/tours/sources";
import type { RouteType, TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";

interface LineRow {
  id: number;
  source: TourSource;
  external_id: string;
  route_type: RouteType;
  one_way: boolean;
  line: { coordinates: [lon: number, lat: number][] };
  access_points: LonLat[];
  summit: (LonLat & { elevationM: number }) | null;
  ascent_m: number | null;
  grade_rank: number | null;
}

/**
 * Finds the legs of all sources that are the same tour (`sameTours`) and points each to the one
 * listed for it (`legs.same_as`). Worked out anew on every import, so a match goes when a line
 * changes. Only activities with another source than Camptocamp have any.
 */
export async function mergeSameTours(db: Db): Promise<void> {
  const activities = await queryRows<{ activity: TourActivity }>(
    db,
    sql`SELECT DISTINCT activity FROM legs WHERE source <> 'camptocamp'`,
  );
  for (const { activity } of activities) {
    const rows = await queryRows<LineRow>(
      db,
      sql`
      SELECT l.id, l.source, l.external_id, l.route_type, l.one_way, ST_AsGeoJSON(ll.line, 5)::json AS line,
        l.ascent_m, l.grade_rank,
        (
          SELECT coalesce(json_agg(json_build_object('lon', ST_X(n.position), 'lat', ST_Y(n.position))), '[]')
          FROM leg_access_points a JOIN nodes n ON n.id = a.node_id
          WHERE a.leg_id = l.id
        ) AS access_points,
        (
          SELECT json_build_object('lon', ST_X(n.position), 'lat', ST_Y(n.position), 'elevationM', n.elevation_m)
          FROM leg_points p JOIN nodes n ON n.id = p.node_id
          WHERE p.leg_id = l.id AND n.elevation_m IS NOT NULL
          ORDER BY n.elevation_m DESC, n.id
          LIMIT 1
        ) AS summit
      FROM legs l
      JOIN leg_lines ll ON ll.leg_id = l.id AND ll.source = l.source
      WHERE l.activity = ${activity}`,
    );
    const same = sameTours(
      activity,
      rows.map((row): ComparableLeg => ({
        id: row.id,
        source: row.source,
        externalId: row.external_id,
        routeType: row.route_type,
        oneWay: row.one_way,
        line: row.line.coordinates.map(([lon, lat]) => ({ lon, lat, elevationM: null })),
        accessPoints: row.access_points,
        summit: row.summit,
        ascentM: row.ascent_m,
        gradeRank: row.grade_rank,
      })),
    );
    const matches = JSON.stringify([...same].map(([id, shown]) => ({ id, shown })));
    await db.execute(sql`
      UPDATE legs AS l
      SET same_as = (
        SELECT m.shown FROM json_to_recordset(${matches}::json) AS m(id int, shown int) WHERE m.id = l.id
      )
      WHERE l.activity = ${activity}`);
  }
}
