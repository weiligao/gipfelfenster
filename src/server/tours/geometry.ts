import "server-only";
import { sql } from "drizzle-orm";
import type { Locale } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { traverseEnds } from "@/lib/tours/journey-ends";
import { TOUR_SOURCES, type TourSource } from "@/lib/tours/sources";
import { titleFor, type Titles } from "@/lib/tours/titles";
import type { TourTrack } from "@/lib/tours/gpx";
import { LINE_TILE_ZOOM, type LineTile, type TourLine } from "@/lib/tours/line-tiles";
import type { TourGeometry } from "@/lib/tours/summary";
import type { RouteType, TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";

interface Row {
  source: string;
  url: string;
  fetched_at: string | Date;
  /** GeoJSON; null when the source has no line for the tour. */
  line: { coordinates: [lon: number, lat: number][] } | null;
  route_type: RouteType;
  waypoint_order: number[] | null;
  waypoints: {
    id: number;
    is_access: boolean;
    name: string;
    kind: TourGeometry["waypoints"][number]["kind"];
    elevation_m: number | null;
    lon: number;
    lat: number;
  }[];
}

/** Which of the tour's ends each access point is, in the order `loadTours` has them; a round trip can start at any. */
function endsOf({ route_type, waypoint_order, waypoints }: Row): ReadonlyMap<number, "start" | "end" | "both"> {
  const ids = waypoints.flatMap(({ id, is_access }) => (is_access ? [id] : []));
  if (route_type === "round-trip") {
    return new Map(ids.map((id) => [id, "both"]));
  }
  const ordered = waypoint_order ? ids.toSorted((a, b) => waypoint_order.indexOf(a) - waypoint_order.indexOf(b)) : ids;
  const [start, end] = traverseEnds(ordered);
  return new Map([
    ...(start === null ? [] : [[start, "start"] as const]),
    ...(end === null ? [] : [[end, "end"] as const]),
  ]);
}

/** A tour's line and waypoints as its own source has them, or null when there is no such tour. */
export async function loadTourGeometry(db: Db, id: number): Promise<Sourced<TourGeometry> | null> {
  const [row] = await queryRows<Row>(
    db,
    sql`
    SELECT ll.source, ll.url, r.fetched_at, l.route_type, l.waypoint_order,
      -- Five decimals, about 1 m; without the elevations, which the map doesn't draw.
      (SELECT ST_AsGeoJSON(ST_Force2D(line.line), 5)::json
        FROM leg_lines line WHERE line.leg_id = l.id AND line.source = l.source) AS line,
      (SELECT coalesce(json_agg(json_build_object('id', n.id, 'name', n.name,
          'is_access', EXISTS (SELECT 1 FROM leg_access_points a WHERE a.leg_id = l.id AND a.node_id = n.id),
          -- What is there, as in the waypoint table.
          'kind', coalesce(n.place_kind, n.kind), 'elevation_m', n.elevation_m,
          'lon', round(ST_X(n.position)::numeric, 5), 'lat', round(ST_Y(n.position)::numeric, 5)) ORDER BY n.id), '[]'::json)
        FROM nodes n
        WHERE n.id IN (
          SELECT node_id FROM leg_access_points WHERE leg_id = l.id
          UNION SELECT node_id FROM leg_points WHERE leg_id = l.id
        )) AS waypoints
    FROM legs l
    JOIN leg_links ll ON ll.leg_id = l.id AND ll.source = l.source
    JOIN source_records r ON r.source = ll.source AND r.kind = ll.kind AND r.external_id = ll.external_id
    WHERE l.id = ${id}
    ORDER BY ll.external_id
    LIMIT 1`,
  );
  // The app lists no tour from a source it doesn't know yet (`loadTours`).
  if (!row || !(row.source in TOUR_SOURCES)) {
    return null;
  }
  const { name, license } = TOUR_SOURCES[row.source as TourSource];
  const ends = endsOf(row);
  return {
    value: {
      line: row.line?.coordinates ?? null,
      waypoints: row.waypoints.map(({ id: node, name: place, kind, elevation_m, lon, lat }) => ({
        name: place,
        kind,
        end: ends.get(node) ?? null,
        elevationM: elevation_m,
        position: { lon, lat },
      })),
    },
    source: { name, url: row.url },
    license,
    asOf: new Date(row.fetched_at).toISOString(),
    method: "stated",
  };
}

/** About 10 m, twice what the stored lines may be off (`simplifyLine`): the chosen tour's own line is drawn over it. */
const TILE_TOLERANCE_DEG = 0.0001;

/**
 * The lines of an activity's listed tours that touch a tile, each as a whole. Without an index on the lines: reading
 * all 14,500 took at most 40 ms per tile (December 2026), and the CDN keeps the answers.
 */
export async function loadTourLines(db: Db, activity: TourActivity, { x, y }: LineTile): Promise<TourLine[]> {
  return queryRows<TourLine>(
    db,
    sql`
    SELECT l.id, ST_AsGeoJSON(ST_Simplify(ST_Force2D(line.line), ${TILE_TOLERANCE_DEG}), 5)::json -> 'coordinates' AS line
    FROM legs l
    JOIN leg_lines line ON line.leg_id = l.id AND line.source = l.source
    WHERE l.activity = ${activity} AND l.same_as IS NULL
      AND ST_Intersects(line.line, ST_Transform(ST_TileEnvelope(${LINE_TILE_ZOOM}, ${x}, ${y}), 4326))
    ORDER BY l.id`,
  );
}

/** A tour's route for a GPX file, with the elevations its source gives and its title in `locale`; null without a line. */
export async function loadTourTrack(db: Db, id: number, locale: Locale): Promise<TourTrack | null> {
  const [geometry, rows] = await Promise.all([
    loadTourGeometry(db, id),
    queryRows<{ title: string; lang: string; titles: Titles | null; line: { coordinates: number[][] } }>(
      db,
      sql`
      SELECT l.title, l.lang, l.titles,
        ST_AsGeoJSON(CASE WHEN line.has_elevation THEN line.line ELSE ST_Force2D(line.line) END, 6)::json AS line
      FROM legs l
      JOIN leg_lines line ON line.leg_id = l.id AND line.source = l.source
      WHERE l.id = ${id}`,
    ),
  ]);
  const [row] = rows;
  if (!geometry || !row) {
    return null;
  }
  const { source, license, value } = geometry;
  return { title: titleFor(row, locale), source, license, line: row.line.coordinates, waypoints: value.waypoints };
}
