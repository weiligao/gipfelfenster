import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { CAMPTOCAMP_LICENCE, type RouteType, type TourActivity } from "@/lib/catalogue/camptocamp";
import type { TourResults, TourStop, TourSummary } from "@/lib/catalogue/tour-summary";
import { withBuffer } from "@/lib/duration";
import type { Sourced } from "@/lib/sourced";
import { PAGE_SIZE, type Range, type TourSearch } from "@/lib/tour-search";
import { queryRows, type Db } from "@/server/db/query";

/** The day tours matching a search, the first `page` pages of them, with every value as a `Sourced` value. */

const GTFS = {
  source: { name: "opentransportdata.swiss", url: "https://opentransportdata.swiss/" },
  licence: { name: "opentransportdata.swiss", url: "https://opentransportdata.swiss/en/terms-of-use/" },
};

interface Row {
  id: number;
  activity: TourActivity;
  title: string;
  url: string;
  route_type: RouteType;
  grade_label: string | null;
  grade_original: string | null;
  ascent_m: number | null;
  descent_m: number | null;
  highest_point_m: number | null;
  duration_min: number | null;
  fetched_at: string | Date;
  stops: { id: string; name: string; distance_m: number; updated_at: string }[];
}

/** `condition`, or also rows where the value is unknown unless the search hides them. */
function limit(column: SQL, condition: SQL, hideUnknown: boolean): SQL {
  return hideUnknown ? sql`(${condition})` : sql`(${condition} OR ${column} IS NULL)`;
}

/** `column` within a range; null ends are open. */
function between(column: SQL, range: Range): SQL | null {
  const parts: SQL[] = [];
  if (range.min !== null) {
    parts.push(sql`${column} >= ${range.min}`);
  }
  if (range.max !== null) {
    parts.push(sql`${column} <= ${range.max}`);
  }
  return parts.length === 0 ? null : sql.join(parts, sql` AND `);
}

function filters(search: TourSearch): SQL {
  const conditions: SQL[] = [sql`l.activity = ${search.activity}`];
  if (search.grades.length > 0) {
    const ranks = search.grades.flatMap((grade) => grade.ranks);
    conditions.push(
      limit(
        sql`l.grade_rank`,
        sql`l.grade_rank IN (${sql.join(
          ranks.map((rank) => sql`${rank}`),
          sql`, `,
        )})`,
        search.hideUnknown,
      ),
    );
  }
  const ascent = between(sql`l.ascent_m`, search.ascentM);
  if (ascent) {
    conditions.push(limit(sql`l.ascent_m`, ascent, search.hideUnknown));
  }
  // In minutes, rounded up to the half hour like withBuffer, so a shown duration and the filter agree.
  const buffered = sql`ceil(l.duration_min * (100 + ${search.bufferPercent}) / 3000.0) * 30`;
  const minutes = (hours: number | null) => (hours === null ? null : Math.round(hours * 60));
  const duration = between(buffered, { min: minutes(search.hours.min), max: minutes(search.hours.max) });
  if (duration) {
    conditions.push(limit(sql`l.duration_min`, duration, search.hideUnknown));
  }
  return sql.join(conditions, sql` AND `);
}

function toSummary(row: Row, bufferPercent: number): TourSummary {
  const asOf = new Date(row.fetched_at).toISOString();
  const camptocamp = <T>(value: T, method: Sourced<T>["method"]): Sourced<T> => ({
    value,
    source: { name: "Camptocamp", url: row.url },
    licence: CAMPTOCAMP_LICENCE,
    asOf,
    method,
  });
  const stated = (value: number | null) => (value === null ? null : camptocamp(value, "stated"));
  const stops: TourStop[] = row.stops.map((stop) => ({
    id: stop.id,
    name: stop.name,
    // Straight line from the access point (Camptocamp) to the stop (GTFS).
    distanceM: { ...GTFS, value: stop.distance_m, asOf: new Date(stop.updated_at).toISOString(), method: "calculated" },
  }));
  return {
    id: row.id,
    activity: row.activity,
    title: row.title,
    url: row.url,
    routeType: row.route_type,
    grade:
      row.grade_label === null || row.grade_original === null
        ? null
        : camptocamp({ label: row.grade_label, original: row.grade_original }, "parsed"),
    ascentM: stated(row.ascent_m),
    descentM: stated(row.descent_m),
    highestPointM: stated(row.highest_point_m),
    duration: row.duration_min === null ? null : camptocamp(withBuffer(row.duration_min, bufferPercent), "calculated"),
    stops,
  };
}

export async function searchTours(db: Db, search: TourSearch): Promise<TourResults> {
  const where = filters(search);
  const [count] = await queryRows<{ total: number; available: number }>(
    db,
    sql`SELECT count(*) FILTER (WHERE ${where})::int AS total, count(*)::int AS available
      FROM legs l WHERE l.activity = ${search.activity}`,
  );
  const total = count?.total ?? 0;
  // An old link can ask for more pages than the results have: show them all.
  const page = Math.min(search.page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const rows = await queryRows<Row>(
    db,
    sql`
    SELECT l.id, l.activity, l.title, l.url, l.route_type, l.grade_label, l.grade_original,
      l.ascent_m, l.descent_m, l.highest_point_m, l.duration_min, r.fetched_at,
      coalesce((
        SELECT json_agg(s ORDER BY s.distance_m, s.name)
        FROM (
          SELECT st.id, st.name, min(n.stop_distance_m) AS distance_m, st.updated_at
          FROM leg_access_points lap
          JOIN nodes n ON n.id = lap.node_id
          JOIN stops st ON st.id = n.stop_id
          WHERE lap.leg_id = l.id
          GROUP BY st.id
        ) s
      ), '[]'::json) AS stops
    FROM legs l
    JOIN source_records r ON r.source = l.source AND r.kind = 'route' AND r.external_id = l.external_id
    WHERE ${where}
    ORDER BY l.title, l.id
    LIMIT ${page * PAGE_SIZE}`,
  );
  const [catalogue] = await queryRows<{ imported_at: string }>(
    db,
    sql`SELECT value->>'importedAt' AS imported_at FROM meta WHERE key = 'catalogue'`,
  );
  return {
    total,
    available: count?.available ?? 0,
    page,
    tours: rows.map((row) => toSummary(row, search.bufferPercent)),
    catalogueAsOf: catalogue?.imported_at ?? null,
  };
}
