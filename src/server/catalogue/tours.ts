import "server-only";
import { sql } from "drizzle-orm";
import type { RouteType, TourActivity } from "@/lib/catalogue/camptocamp";
import type { CatalogueTour } from "@/lib/catalogue/tour-filter";
import { queryRows, type Db } from "@/server/db/query";

/**
 * Every day tour of an activity, with its access points and their stops, for
 * `filterTours` (`src/lib/catalogue/tour-filter.ts`). The page caches the result per
 * catalogue import, in a compact form (`src/server/search.ts`), so searching costs no
 * database read.
 */

interface Row {
  id: number;
  activity: TourActivity;
  title: string;
  url: string;
  route_type: RouteType;
  grade_label: string | null;
  grade_original: string | null;
  grade_rank: number | null;
  ascent_m: number | null;
  descent_m: number | null;
  highest_point_m: number | null;
  fetched_at: string | Date;
  access_points: { stops: { id: string; name: string }[] }[];
}

const iso = (value: string | Date) => new Date(value).toISOString();

function toTour(row: Row): CatalogueTour {
  return {
    id: row.id,
    activity: row.activity,
    title: row.title,
    url: row.url,
    routeType: row.route_type,
    grade:
      row.grade_label === null || row.grade_original === null || row.grade_rank === null
        ? null
        : { label: row.grade_label, original: row.grade_original, rank: row.grade_rank },
    ascentM: row.ascent_m,
    descentM: row.descent_m,
    highestPointM: row.highest_point_m,
    fetchedAt: iso(row.fetched_at),
    accessPoints: row.access_points,
  };
}

export async function loadTours(db: Db, activity: TourActivity): Promise<CatalogueTour[]> {
  const rows = await queryRows<Row>(
    db,
    sql`
    SELECT l.id, l.activity, l.title, l.url, l.route_type, l.grade_label, l.grade_original, l.grade_rank,
      l.ascent_m, l.descent_m, l.highest_point_m, r.fetched_at,
      coalesce((
        SELECT json_agg(json_build_object('stops', json_build_array(
          json_build_object('id', st.id, 'name', st.name))) ORDER BY n.id)
        FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id
        JOIN stops st ON st.id = n.stop_id
        WHERE lap.leg_id = l.id
      ), '[]'::json) AS access_points
    FROM legs l
    JOIN source_records r ON r.source = l.source AND r.kind = 'route' AND r.external_id = l.external_id
    WHERE l.activity = ${activity}
    ORDER BY l.id`,
  );
  return rows.map(toTour);
}

/** When the catalogue was last imported (ISO), or null before the first import: the cache key. */
export async function catalogueVersion(db: Db): Promise<string | null> {
  const rows = await queryRows<{ updated_at: string | Date }>(
    db,
    sql`SELECT updated_at FROM meta WHERE key = 'catalogue'`,
  );
  return rows[0] ? iso(rows[0].updated_at) : null;
}
