import "server-only";
import { sql } from "drizzle-orm";
import { ASPECTS } from "@/lib/avalanche/bulletin";
import { SKI_STYLES } from "@/lib/ski-styles";
import type { LonLat } from "@/lib/geo";
import { TOUR_SOURCES, type TourSource } from "@/lib/tours/sources";
import type { Titles } from "@/lib/tours/titles";
import type { StatedTimes } from "@/lib/tours/imported";
import type { SurfaceKm } from "@/lib/tours/surface";
import { GRADE_RECORD, type FerrataGrade } from "@/lib/tours/ferrata-grade";
import type { RouteType, TourActivity } from "@/lib/tours/tour";
import type { Tour } from "@/lib/tours/loaded";
import { STOP_THERE_M } from "@/lib/tours/imported";
import { STOP_AT_M } from "@/lib/tours/named-places";
import type { PointKind } from "@/lib/tours/waypoint-kinds";
import type { TravelStop } from "@/lib/travel/stop";
import type { StopDistance } from "@/lib/walks/to-stop";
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
  lang: string;
  titles: Titles | null;
  /** At least one: legs without a link aren't loaded. */
  sources: LinkRow[];
  also_at: (LinkRow & { id: number; title: string; lang: string; titles: Titles | null })[];
  variants: number[];
  approach_url: string | null;
  route_type: RouteType;
  one_way: boolean;
  has_line: boolean;
  grade_label: string | null;
  grade_original: string | null;
  grade_rank: number | null;
  /** OpenStreetMap's, where the tour's own source has none. */
  other_grade: (FerrataGrade & { fetched_at: string }) | null;
  ascent_m: number | null;
  descent_m: number | null;
  distance_km: number | null;
  highest_point_m: number | null;
  climb_from_m: number | null;
  climb_from_name: string | null;
  climb_with_lift: boolean | null;
  aspects: string[];
  ski_styles: string[];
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
    untimed: { id: string; name: string } | null;
  }[];
  points: PointRow[];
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

function gradeOf({
  grade_label: label,
  grade_original: original,
  grade_rank: rank,
  other_grade: other,
}: Row): Tour["grade"] {
  if (label !== null && original !== null && rank !== null) {
    return { label, original, rank };
  }
  return (
    other && {
      label: other.label,
      original: other.original,
      rank: other.rank,
      from: { url: other.url, fetchedAt: iso(other.fetched_at) },
    }
  );
}

function toTour(row: Row): Tour {
  const oneWay = row.one_way && row.route_type === "traverse";
  const order = row.waypoint_order ?? [];
  const accessPoints =
    row.route_type === "traverse" && row.waypoint_order
      ? [...row.access_points].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      : row.access_points;
  return {
    id: row.id,
    activity: row.activity,
    title: row.title,
    lang: row.lang,
    titles: row.titles,
    sources: row.sources.map(toLink) as Tour["sources"],
    alsoAt: row.also_at.map((link) => ({
      ...toLink(link),
      id: link.id,
      title: link.title,
      lang: link.lang,
      titles: link.titles,
    })),
    variants: row.variants,
    approachUrl: row.approach_url,
    routeType: row.route_type,
    // A loop can be started anywhere, so its direction doesn't matter.
    oneWay,
    hasLine: row.has_line,
    grade: gradeOf(row),
    ascentM: row.ascent_m,
    descentM: row.descent_m,
    distanceKm: row.distance_km,
    highestPointM: row.highest_point_m,
    climbFrom:
      row.climb_with_lift === null
        ? null
        : { elevationM: row.climb_from_m, name: row.climb_from_name, withLift: row.climb_with_lift },
    // In compass order, as the cached form packs them (`src/lib/tours/pack.ts`).
    aspects: ASPECTS.filter((aspect) => row.aspects.includes(aspect)),
    skiStyles: SKI_STYLES.filter((style) => row.ski_styles.includes(style)),
    waypointOrder: row.waypoint_order,
    accessPoints: accessPoints.map((point) => ({
      id: point.id,
      name: point.name,
      elevationM: point.elevation_m,
      position: position(point),
      forecastPage: forecastPage(point.forecast_place, point.locality_name),
      stops: point.stops,
      kind: point.kind,
      stopIsThere: point.nearest_stop_m !== null && point.nearest_stop_m <= STOP_THERE_M,
      remote: point.stops.length > 0 ? null : { untimed: point.untimed },
    })),
    points: row.points.map(toPoint),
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

/**
 * What a tour's own page needs to find it: its activity, and the ID it is listed under, another one's when both are the
 * same tour. With the times its source states, its surface, the stops at its waypoints and the walks to its stops, which only that
 * page shows, so the cached tours don't grow.
 * Null when there is none.
 */
export async function findTour(
  db: Db,
  id: number,
): Promise<{
  activity: TourActivity;
  listedAs: number;
  stated: StatedTimes;
  surface: SurfaceKm | null;
  /** By node ID: the stop right at a waypoint. */
  stops: Record<number, TravelStop>;
  /** How far the stops of its starts and ends are. */
  stopDistances: StopDistance[];
} | null> {
  const [row] = await queryRows<{
    activity: TourActivity;
    listed_as: number;
    ascent_min: number | null;
    descent_min: number | null;
    walking_min: number | null;
    walking_back_min: number | null;
    surface: SurfaceKm | null;
    stops: Record<number, TravelStop>;
    stop_distances: StopDistance[];
  }>(
    db,
    sql`SELECT activity, coalesce(same_as, id) AS listed_as,
          ascent_min, descent_min, walking_min, walking_back_min, surface,
          coalesce((
            SELECT json_object_agg(n.id, json_build_object('id', s.id, 'name', s.name))
            FROM nodes n JOIN stops s ON s.id = n.stop_id
            WHERE n.stop_distance_m <= ${STOP_AT_M}::int AND n.id IN (
              SELECT node_id FROM leg_points WHERE leg_id = legs.id
              UNION SELECT node_id FROM leg_access_points WHERE leg_id = legs.id
            )
          ), '{}'::json) AS stops,
          coalesce((
            SELECT json_agg(json_build_object('placeId', n.id, 'stopId', s.id,
              'distanceM', coalesce(w.distance_m, round(ST_Distance(s.position::geography, n.position::geography))),
              'climb', CASE WHEN w.node_id IS NOT NULL
                THEN json_build_object('ascentM', w.ascent_m, 'descentM', w.descent_m) END) ORDER BY n.id, s.id)
            FROM leg_access_points lap JOIN nodes n ON n.id = lap.node_id
            JOIN stops s ON s.id = ANY(n.stop_id || n.next_stop_ids)
            LEFT JOIN stop_walks w ON w.node_id = n.id AND w.stop_id = s.id
            WHERE lap.leg_id = legs.id
          ), '[]'::json) AS stop_distances
        FROM legs WHERE id = ${id}`,
  );
  return row
    ? {
        activity: row.activity,
        listedAs: row.listed_as,
        stated: {
          ascentMin: row.ascent_min,
          descentMin: row.descent_min,
          walkingMin: row.walking_min,
          walkingBackMin: row.walking_back_min,
        },
        surface: row.surface,
        stops: row.stops,
        stopDistances: row.stop_distances,
      }
    : null;
}

/** What a favorite keeps of a tour (src/server/favorites.ts); of the tour it is listed under, if that is another one. */
export async function findFavorite(
  db: Db,
  id: number,
): Promise<{ id: number; source: TourSource; externalId: string; activity: TourActivity; title: string } | null> {
  const [row] = await queryRows<{
    id: number;
    source: TourSource;
    external_id: string;
    activity: TourActivity;
    title: string;
  }>(
    db,
    sql`SELECT l.id, l.source, l.external_id, l.activity, l.title
        FROM legs asked JOIN legs l ON l.id = coalesce(asked.same_as, asked.id)
        WHERE asked.id = ${id}`,
  );
  return row
    ? { id: row.id, source: row.source, externalId: row.external_id, activity: row.activity, title: row.title }
    : null;
}

/** The ID a record at a source is listed with now, or null when the source no longer has it. */
export async function findByRecord(
  db: Db,
  { source, externalId, activity }: { source: TourSource; externalId: string; activity: TourActivity },
): Promise<number | null> {
  const [row] = await queryRows<{ id: number }>(
    db,
    sql`SELECT coalesce(same_as, id) AS id FROM legs
        WHERE source = ${source} AND external_id = ${externalId} AND activity = ${activity}`,
  );
  return row?.id ?? null;
}

/** The tours listed under another ID, as both are the same tour, each with that ID. */
export async function loadSameAs(db: Db): Promise<[number, number][]> {
  const rows = await queryRows<{ id: number; same_as: number }>(
    db,
    sql`SELECT id, same_as FROM legs WHERE same_as IS NOT NULL ORDER BY id`,
  );
  return rows.map((row) => [row.id, row.same_as]);
}

/** The tours listed: those that are the same as another one come with it, in `alsoAt`. */
export async function loadTours(db: Db, activity: TourActivity): Promise<Tour[]> {
  const rows = await queryRows<Row>(
    db,
    sql`
    SELECT l.id, l.activity, l.title, l.lang, l.titles, links.sources, same.also_at, l.variants, l.approach_url, l.route_type, l.one_way,
      EXISTS (SELECT 1 FROM leg_lines ll WHERE ll.leg_id = l.id) AS has_line, l.grade_label, l.grade_original, l.grade_rank,
      g.payload::jsonb || jsonb_build_object('fetched_at', g.fetched_at) AS other_grade,
      l.ascent_m, l.descent_m, l.distance_km, l.highest_point_m, l.climb_from_m, l.climb_from_name, l.climb_with_lift,
      l.aspects, l.ski_styles, l.waypoint_order,
      coalesce((
        SELECT json_agg(json_build_object('id', n.id, 'name', n.name, 'elevation_m', n.elevation_m,
          'forecast_place', CASE WHEN n.forecast_page_exists THEN n.forecast_place END,
          'locality_name', n.locality_name,
          'lon', ST_X(n.position), 'lat', ST_Y(n.position), 'nearest_stop_m', n.nearest_stop_m,
          'kind', CASE WHEN n.kind = 'access-point' THEN n.place_kind ELSE n.kind END,
          'stops', coalesce((
            SELECT json_agg(json_build_object('id', st.id, 'name', st.name)
              ORDER BY array_position(n.stop_id || n.next_stop_ids, st.id))
            FROM stops st WHERE st.id = ANY(n.stop_id || n.next_stop_ids)
          ), '[]'::json),
          'untimed', CASE WHEN us.id IS NOT NULL THEN json_build_object('id', us.id, 'name', us.name) END) ORDER BY n.id)
        FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id
        LEFT JOIN stops us ON us.id = n.untimed_stop_id
        WHERE lap.leg_id = l.id
      ), '[]'::json) AS access_points,
      coalesce((
        SELECT json_agg(json_build_object('id', n.id, 'kind', n.kind, 'name', n.name, 'elevation_m', n.elevation_m,
          'lon', ST_X(n.position), 'lat', ST_Y(n.position),
          'forecast_place', CASE WHEN n.forecast_page_exists AND n.locality_name IS NULL THEN n.forecast_place END)
          ORDER BY n.elevation_m DESC NULLS LAST, n.id)
        FROM leg_points lp
        JOIN nodes n ON n.id = lp.node_id
        WHERE lp.leg_id = l.id
      ), '[]'::json) AS points
    FROM legs l
    LEFT JOIN source_records g ON l.activity = 'via_ferrata' AND l.grade_label IS NULL
      AND g.source = 'via_ferratas' AND g.kind = ${GRADE_RECORD} AND g.external_id = l.source || '/' || l.external_id
    CROSS JOIN LATERAL (
      SELECT json_agg(json_build_object('source', ll.source, 'url', ll.url, 'fetched_at', r.fetched_at)
        ORDER BY ll.source, ll.external_id) AS sources
      FROM leg_links ll
      JOIN source_records r ON r.source = ll.source AND r.kind = ll.kind AND r.external_id = ll.external_id
      WHERE ll.leg_id = l.id AND ll.source IN (${KNOWN_SOURCES})
    ) AS links
    CROSS JOIN LATERAL (
      SELECT coalesce(json_agg(json_build_object('source', ll.source, 'url', ll.url, 'fetched_at', r.fetched_at,
        'id', other.id, 'title', other.title, 'lang', other.lang, 'titles', other.titles) ORDER BY ll.source, other.id), '[]'::json) AS also_at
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
