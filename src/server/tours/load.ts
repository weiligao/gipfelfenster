import "server-only";
import { sql } from "drizzle-orm";
import { ASPECTS } from "@/lib/avalanche/bulletin";
import type { LonLat } from "@/lib/geo";
import { withBorrowed } from "@/lib/tours/borrowed-points";
import { TOUR_SOURCES, type TourSource } from "@/lib/tours/sources";
import type { RouteType, TourActivity } from "@/lib/tours/tour";
import type { Tour } from "@/lib/tours/loaded";
import type { PointKind } from "@/lib/tours/waypoint-kinds";
import { queryRows, type Db } from "@/server/db/query";

/**
 * Every tour of an activity, with its access points and their stops, for
 * `filterTours` (`src/lib/tours/filter.ts`). The page caches the result per
 * import, in a compact form (`src/server/search.ts`), so searching costs no
 * database read.
 */

interface LinkRow {
  source: TourSource;
  url: string;
  fetched_at: string;
}

interface PointRow {
  id: number;
  kind: Tour["points"][number]["kind"];
  name: string;
  elevation_m: number | null;
  forecast_place: string | null;
  lon: number;
  lat: number;
}

interface Row {
  id: number;
  activity: TourActivity;
  title: string;
  /** At least one: legs without a link aren't loaded. */
  sources: LinkRow[];
  also_at: (LinkRow & { id: number; title: string; grade_label: string | null })[];
  /** The waypoints of the same tour on Camptocamp. */
  borrowed: PointRow[];
  /** Where along the leg's line the waypoints are, with borrowed ones only: node ID and share of its length. */
  along: [id: number, share: number][];
  route_type: RouteType;
  one_way: boolean;
  days: number[];
  has_line: boolean;
  grade_label: string | null;
  grade_original: string | null;
  grade_rank: number | null;
  ascent_m: number | null;
  descent_m: number | null;
  highest_point_m: number | null;
  aspects: string[];
  waypoint_order: number[] | null;
  access_points: {
    id: number;
    name: string;
    elevation_m: number | null;
    forecast_place: string | null;
    locality_name: string | null;
    lon: number;
    lat: number;
    stops: { id: string; name: string }[];
    kind: PointKind | null;
    nearest_stop_m: number | null;
  }[];
  points: PointRow[];
  route_points: { id: number; name: string; elevation_m: number | null }[];
}

const toLink = (link: LinkRow) => ({ source: link.source, url: link.url, fetchedAt: iso(link.fetched_at) });
const forecastPage = (place: string | null, locality: string | null) => (place === null ? null : { place, locality });

const iso = (value: string | Date) => new Date(value).toISOString();
/** Four decimals, about 10 m: enough for a marker on the map, and short in the cached form. */
const round4 = (value: number) => Math.round(value * 10_000) / 10_000;
const position = ({ lon, lat }: LonLat): LonLat => ({ lon: round4(lon), lat: round4(lat) });

const toPoint = (point: PointRow): Tour["points"][number] => ({
  id: point.id,
  kind: point.kind,
  name: point.name,
  elevationM: point.elevation_m,
  position: position(point),
  forecastPage: forecastPage(point.forecast_place, null),
});

function toTour(row: Row): Tour {
  const waypoints = withBorrowed(
    row.points.map(toPoint),
    row.borrowed.map(toPoint),
    row.waypoint_order,
    new Map(row.along),
  );
  const oneWay = row.one_way && row.route_type === "traverse";
  const order = row.waypoint_order ?? [];
  const accessPoints = oneWay
    ? [...row.access_points].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
    : row.access_points;
  return {
    id: row.id,
    activity: row.activity,
    title: row.title,
    sources: row.sources.map(toLink) as Tour["sources"],
    alsoAt: row.also_at.map((link) => ({
      ...toLink(link),
      id: link.id,
      title: link.title,
      gradeLabel: link.grade_label,
    })),
    routeType: row.route_type,
    // A loop can be started anywhere, so its direction doesn't matter.
    oneWay,
    days: row.days,
    hasLine: row.has_line,
    grade:
      row.grade_label === null || row.grade_original === null || row.grade_rank === null
        ? null
        : { label: row.grade_label, original: row.grade_original, rank: row.grade_rank },
    ascentM: row.ascent_m,
    descentM: row.descent_m,
    highestPointM: row.highest_point_m,
    // In compass order, as the cached form packs them (`src/lib/tours/pack.ts`).
    aspects: ASPECTS.filter((aspect) => row.aspects.includes(aspect)),
    waypointOrder: waypoints.order,
    accessPoints: accessPoints.map((point) => ({
      id: point.id,
      name: point.name,
      elevationM: point.elevation_m,
      position: position(point),
      forecastPage: forecastPage(point.forecast_place, point.locality_name),
      stops: point.stops,
      kind: point.kind,
      remote: point.stops.length > 0 ? null : { stopM: point.nearest_stop_m },
    })),
    points: waypoints.points,
    routePoints: row.route_points.map((point) => ({
      id: point.id,
      km: Number(point.name),
      elevationM: point.elevation_m,
    })),
  };
}

/**
 * Jobs run `main`'s code, the app a release: an import can write a source before the app that
 * knows it is live. Links to such a source are left out, and with them its tours.
 */
const KNOWN_SOURCES = sql.join(
  Object.keys(TOUR_SOURCES).map((source) => sql`${source}`),
  sql`, `,
);

/** A summit, pass, hut, … as `PointRow`; `n` is its node. */
const POINT = sql`json_build_object('id', n.id, 'kind', n.kind, 'name', n.name, 'elevation_m', n.elevation_m,
  'lon', ST_X(n.position), 'lat', ST_Y(n.position),
  'forecast_place', CASE WHEN n.forecast_page_exists AND n.locality_name IS NULL THEN n.forecast_place END)`;

/** The waypoints of the Camptocamp legs that are the same tour as the leg `l`. */
const BORROWED = sql`SELECT lp.node_id FROM leg_points lp JOIN legs c ON c.id = lp.leg_id
  WHERE c.same_as = l.id AND c.source = 'camptocamp'`;

/** The tours listed: those that are the same as another one come with it, in `alsoAt`. */
export async function loadTours(db: Db, activity: TourActivity): Promise<Tour[]> {
  const rows = await queryRows<Row>(
    db,
    sql`
    SELECT l.id, l.activity, l.title, links.sources, same.also_at, same.borrowed, same.along, l.route_type, l.one_way, l.days,
      EXISTS (SELECT 1 FROM leg_lines ll WHERE ll.leg_id = l.id) AS has_line, l.grade_label, l.grade_original, l.grade_rank,
      l.ascent_m, l.descent_m, l.highest_point_m, l.aspects, l.waypoint_order,
      coalesce((
        SELECT json_agg(json_build_object('id', n.id, 'name', n.name, 'elevation_m', n.elevation_m,
          'forecast_place', CASE WHEN n.forecast_page_exists THEN n.forecast_place END,
          'locality_name', n.locality_name,
          'lon', ST_X(n.position), 'lat', ST_Y(n.position), 'nearest_stop_m', n.nearest_stop_m,
          'kind', CASE WHEN n.kind = 'access-point' THEN n.place_kind ELSE n.kind END,
          'stops', CASE WHEN st.id IS NULL THEN '[]'::json
            ELSE json_build_array(json_build_object('id', st.id, 'name', st.name)) END) ORDER BY n.id)
        FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id
        LEFT JOIN stops st ON st.id = n.stop_id
        WHERE lap.leg_id = l.id
      ), '[]'::json) AS access_points,
      coalesce((
        SELECT json_agg(${POINT} ORDER BY n.elevation_m DESC NULLS LAST, n.id)
        FROM leg_points lp
        JOIN nodes n ON n.id = lp.node_id
        -- Imports before December 2026 wrote unnamed tops as waypoints; each source's next one deletes them.
        WHERE lp.leg_id = l.id AND n.kind <> 'high-point'
      ), '[]'::json) AS points,
      coalesce((
        SELECT json_agg(json_build_object('id', n.id, 'name', n.name, 'elevation_m', n.elevation_m)
          ORDER BY n.name::int)
        FROM leg_route_points lrp
        JOIN nodes n ON n.id = lrp.node_id
        WHERE lrp.leg_id = l.id
      ), '[]'::json) AS route_points
    FROM legs l
    CROSS JOIN LATERAL (
      SELECT json_agg(json_build_object('source', ll.source, 'url', ll.url, 'fetched_at', r.fetched_at)
        ORDER BY ll.source, ll.external_id) AS sources
      FROM leg_links ll
      JOIN source_records r ON r.source = ll.source AND r.kind = ll.kind AND r.external_id = ll.external_id
      WHERE ll.leg_id = l.id AND ll.source IN (${KNOWN_SOURCES})
    ) AS links
    CROSS JOIN LATERAL (
      SELECT coalesce(json_agg(json_build_object('source', ll.source, 'url', ll.url, 'fetched_at', r.fetched_at,
        'id', other.id, 'title', other.title, 'grade_label', other.grade_label) ORDER BY ll.source, other.id), '[]'::json) AS also_at,
        coalesce((
          SELECT json_agg(${POINT}) FROM nodes n WHERE n.id IN (${BORROWED})
        ), '[]'::json) AS borrowed,
        coalesce((
          SELECT json_agg(json_build_array(n.id, ST_LineLocatePoint(ST_Force2D(line.line), n.position)))
          FROM nodes n JOIN leg_lines line ON line.leg_id = l.id AND line.source = l.source
          WHERE EXISTS (${BORROWED}) AND (n.id = ANY(l.waypoint_order) OR n.id IN (${BORROWED}))
        ), '[]'::json) AS along
      FROM legs other
      JOIN leg_links ll ON ll.leg_id = other.id
      JOIN source_records r ON r.source = ll.source AND r.kind = ll.kind AND r.external_id = ll.external_id
      WHERE other.same_as = l.id AND ll.source IN (${KNOWN_SOURCES})
    ) AS same
    WHERE l.activity = ${activity} AND l.same_as IS NULL AND links.sources IS NOT NULL
    ORDER BY l.id`,
  );
  return rows.map(toTour);
}
