import "server-only";
import { sql } from "drizzle-orm";
import type { RouteType, TourActivity } from "@/lib/catalogue/camptocamp";
import type { CatalogueTour } from "@/lib/catalogue/tour-filter";
import { ascentShare } from "@/lib/duration";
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
  ascent_km: number | null;
  descent_km: number | null;
  duration_min: number | null;
  fetched_at: string | Date;
  access_points: { stops: { id: string; name: string; distance_m: number }[] }[];
  stops_as_of: string | Date | null;
}

const iso = (value: string | Date) => new Date(value).toISOString();
const roundShare = (share: number) => Math.round(share * 1000) / 1000;

function toTour(row: Row): CatalogueTour {
  // Rounded to thousandths, as the compact cached form keeps it (src/lib/catalogue/tour-pack.ts).
  const share =
    row.ascent_m === null || row.descent_m === null
      ? 0.5
      : roundShare(
          ascentShare(
            {
              ascentM: row.ascent_m,
              descentM: row.descent_m,
              ascentKm: row.ascent_km ?? 0,
              descentKm: row.descent_km ?? 0,
            },
            row.activity,
          ),
        );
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
    durationMin: row.duration_min,
    ascentShare: share,
    fetchedAt: iso(row.fetched_at),
    accessPoints: row.access_points.map((point) => ({
      stops: point.stops.map((stop) => ({ id: stop.id, name: stop.name, distanceM: stop.distance_m })),
    })),
    stopsAsOf: iso(row.stops_as_of ?? row.fetched_at),
  };
}

export async function loadTours(db: Db, activity: TourActivity): Promise<CatalogueTour[]> {
  const rows = await queryRows<Row>(
    db,
    sql`
    SELECT l.id, l.activity, l.title, l.url, l.route_type, l.grade_label, l.grade_original, l.grade_rank,
      l.ascent_m, l.descent_m, l.highest_point_m, l.ascent_km, l.descent_km, l.duration_min, r.fetched_at,
      coalesce((
        SELECT json_agg(json_build_object('stops', json_build_array(
          json_build_object('id', st.id, 'name', st.name, 'distance_m', n.stop_distance_m))) ORDER BY n.id)
        FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id
        JOIN stops st ON st.id = n.stop_id
        WHERE lap.leg_id = l.id
      ), '[]'::json) AS access_points,
      (
        SELECT max(st.updated_at)
        FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id
        JOIN stops st ON st.id = n.stop_id
        WHERE lap.leg_id = l.id
      ) AS stops_as_of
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
