import "server-only";
import { sql } from "drizzle-orm";
import type { LonLat } from "@/lib/geo";
import { barrierFreeLevel } from "@/lib/grades";
import { relatedTours, type ComparableLeg } from "@/lib/tours/same-tour";
import type { TourSource } from "@/lib/tours/sources";
import type { RouteType, TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";

interface LineRow {
  id: number;
  source: TourSource;
  external_id: string;
  grade_original: string | null;
  route_type: RouteType;
  one_way: boolean;
  line: { coordinates: [lon: number, lat: number][] };
  summit: (LonLat & { elevationM: number }) | null;
}

/**
 * Finds the legs of all sources that are the same tour (`relatedTours`) and points each to the one
 * listed for it (`legs.same_as`), and links the variants among those listed (`legs.variants`). Worked out anew on every import, so a match goes when a line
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
      SELECT l.id, l.source, l.external_id, l.grade_original, l.route_type, l.one_way, ST_AsGeoJSON(ll.line, 5)::json AS line,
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
    const { same, variants } = relatedTours(
      activity,
      rows.map((row): ComparableLeg => ({
        id: row.id,
        source: row.source,
        externalId: row.external_id,
        routeType: row.route_type,
        oneWay: row.one_way,
        line: row.line.coordinates.map(([lon, lat]) => ({ lon, lat, elevationM: null })),
        summit: row.summit,
      })),
    );
    // Behind another tour, a barrier-free trail couldn't be found as one.
    const barrierFree = new Set(
      rows.filter((row) => barrierFreeLevel(row.grade_original ?? "") !== null).map((row) => row.id),
    );
    const related = [
      ...[...same].filter(([id]) => !barrierFree.has(id)).map(([id, shown]) => ({ id, shown, variants: [] })),
      ...[...variants].map(([id, others]) => ({ id, shown: null, variants: others })),
    ];
    await db.execute(sql`
      UPDATE legs AS l
      SET same_as = r.shown, variants = coalesce(r.variants, '{}')
      FROM legs AS leg
      LEFT JOIN json_to_recordset(${JSON.stringify(related)}::json) AS r(id int, shown int, variants int[]) ON r.id = leg.id
      WHERE leg.id = l.id AND l.activity = ${activity}`);
  }
}
