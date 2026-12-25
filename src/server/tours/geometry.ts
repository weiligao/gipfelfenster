import "server-only";
import { sql } from "drizzle-orm";
import type { Sourced } from "@/lib/sourced";
import { TOUR_SOURCES, type TourSource } from "@/lib/tours/sources";
import type { TourGeometry } from "@/lib/tours/summary";
import { queryRows, type Db } from "@/server/db/query";

interface Row {
  source: string;
  url: string;
  fetched_at: string | Date;
  /** GeoJSON; null when the source has no line for the tour. */
  line: { coordinates: [lon: number, lat: number][] } | null;
  waypoints: {
    name: string;
    kind: TourGeometry["waypoints"][number]["kind"];
    elevation_m: number | null;
    lon: number;
    lat: number;
  }[];
}

/** A tour's line and waypoints as its own source has them, or null when there is no such tour. */
export async function loadTourGeometry(db: Db, id: number): Promise<Sourced<TourGeometry> | null> {
  const [row] = await queryRows<Row>(
    db,
    sql`
    SELECT ll.source, ll.url, r.fetched_at,
      -- Five decimals, about 1 m; without the elevations, which the map doesn't draw.
      (SELECT ST_AsGeoJSON(ST_Force2D(line.line), 5)::json
        FROM leg_lines line WHERE line.leg_id = l.id AND line.source = l.source) AS line,
      (SELECT coalesce(json_agg(json_build_object('name', n.name, 'kind', n.kind, 'elevation_m', n.elevation_m,
          'lon', round(ST_X(n.position)::numeric, 5), 'lat', round(ST_Y(n.position)::numeric, 5)) ORDER BY n.id), '[]'::json)
        FROM nodes n
        WHERE n.id IN (
          SELECT node_id FROM leg_access_points WHERE leg_id = l.id
          UNION SELECT node_id FROM leg_points WHERE leg_id = l.id
        ) AND n.kind <> 'high-point') AS waypoints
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
  return {
    value: {
      line: row.line?.coordinates ?? null,
      waypoints: row.waypoints.map(({ elevation_m, lon, lat, ...waypoint }) => ({
        ...waypoint,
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
