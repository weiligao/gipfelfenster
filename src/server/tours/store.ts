import "server-only";
import { and, eq, inArray, isNotNull, notInArray, sql, type SQL } from "drizzle-orm";
import {
  MAX_NEAREST_STOP_WALK_MIN,
  MAX_NEXT_STOP_DISTANCE_M,
  MAX_NEXT_STOPS,
  MAX_STOP_CLIMB_M,
  MAX_STOP_DISTANCE_M,
  MAX_STOP_WALK_MIN,
  MIN_WALK_SAVED_MIN,
  preferStops,
  STOP_THERE_M,
  type ImportedEnd,
  type ImportedLeg,
} from "@/lib/tours/imported";
import { simplifyLine } from "@/lib/tours/line";
import type { TourSource } from "@/lib/tours/sources";
import { chunks, excluded, point } from "@/server/db/batch";
import type { Db } from "@/server/db/query";
import { mergeSameTours } from "./merge";
import { legAccessPoints, legLines, legLinks, legPoints, legs, nodes, stops, stopWalks } from "@/server/db/schema";
import { nearestTimedStops } from "./near-stops";

/**
 * Writes one source's legs and places, whichever source it is. An import calls `writePlaces`
 * with every leg it mapped, then `writeLegs` with the same and what it returned, all in one
 * transaction (pass it as `db`). IDs of legs and nodes that are still there stay the same; the
 * rest of that source's are deleted.
 */

/**
 * Upserts the access points, summits, passes, huts, crags and waterfalls of `mapped`, once each,
 * deletes the source's other nodes, and chooses each place's stop. Returns whether
 * a place, by its external ID, has one that serves a tour starting or ending there.
 */
export async function writePlaces(
  db: Db,
  source: TourSource,
  mapped: readonly ImportedLeg[],
  now: Date,
): Promise<(externalId: string) => boolean> {
  type Place = ImportedEnd & { kind: (typeof nodes.$inferInsert)["kind"] };
  const places = new Map<string, Place>();
  for (const leg of mapped) {
    for (const place of leg.accessPoints) {
      places.set(place.externalId, { ...place, kind: "access-point" });
    }
    // After its ends: one that is also a point stays a hut or summit.
    for (const place of leg.points) {
      places.set(place.externalId, place);
    }
  }
  const nodeIds: number[] = [];
  for (const chunk of chunks([...places.values()])) {
    const rows = await db
      .insert(nodes)
      .values(
        chunk.map((place) => ({
          kind: place.kind,
          name: place.name,
          elevationM: place.elevationM === null ? null : Math.round(place.elevationM),
          position: point(place.position.lon, place.position.lat),
          source,
          externalId: place.externalId,
          placeKind: place.placeKind ?? null,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [nodes.source, nodes.externalId],
        set: {
          kind: excluded("kind"),
          placeKind: excluded("place_kind"),
          name: excluded("name"),
          elevationM: excluded("elevation_m"),
          position: excluded("position"),
          updatedAt: excluded("updated_at"),
        },
      })
      .returning({ id: nodes.id });
    nodeIds.push(...rows.map((row) => row.id));
  }
  await db.delete(nodes).where(and(eq(nodes.source, source), notInArray(nodes.id, nodeIds)));

  await assignStops(db, source);
  const rows = await db
    .select({ externalId: nodes.externalId })
    .from(nodes)
    .where(and(eq(nodes.source, source), isNotNull(nodes.stopId)));
  const withStop = new Set(rows.map(({ externalId }) => externalId));
  return (externalId) => withStop.has(externalId);
}

/**
 * Finds the stops anew: of one source's places when an import has written them, of every source's when the stops
 * themselves or the walks to them have changed. A place without walks yet gets its stop by the straight line.
 */
export async function assignStops(db: Db, source?: TourSource): Promise<void> {
  /** Whether a stop serves the place by the straight line: right there, or within `meters` and about as high, if both elevations are known. */
  const serves = (stop: SQL, meters: number) => sql`(${stop}.distance <= ${STOP_THERE_M}::int
    OR ${stop}.distance <= ${meters}::int
      AND coalesce(abs(n2.elevation_m - ${stop}.elevation_m) <= ${MAX_STOP_CLIMB_M}::int, true))`;
  // Of points too, since a tour can start at one.
  await db.execute(sql`
    UPDATE ${nodes} AS n
    SET nearest_stop_m = near.nearest_m,
      stop_id = near.stop_id,
      stop_distance_m = near.stop_m,
      next_stop_ids = coalesce(near.next_ids, '{}'),
      untimed_stop_id = CASE WHEN ${serves(sql`untimed`, MAX_STOP_DISTANCE_M)} THEN untimed.id END
    FROM ${nodes} AS n2
    LEFT JOIN LATERAL (
      WITH candidate AS (
        SELECT s.*, w.minutes FROM (${nearestTimedStops(sql`n2`)}) AS s
        LEFT JOIN ${stopWalks} AS w ON w.node_id = n2.id AND w.stop_id = s.id
      ),
      nearest AS (SELECT * FROM candidate ORDER BY distance, id LIMIT 1),
      quickest AS (SELECT * FROM candidate WHERE minutes IS NOT NULL ORDER BY minutes, distance, id LIMIT 1),
      stop AS (
        SELECT chosen.id, chosen.distance
        FROM nearest LEFT JOIN quickest ON true
        CROSS JOIN LATERAL (
          SELECT ${serves(sql`nearest`, MAX_STOP_DISTANCE_M)}
            AND coalesce(nearest.minutes <= ${MAX_NEAREST_STOP_WALK_MIN}::int, true) AS nearest_serves
        ) AS rule
        JOIN candidate AS chosen ON chosen.id = CASE
          WHEN quickest.id IS NULL OR nearest.minutes - quickest.minutes <= ${MIN_WALK_SAVED_MIN}::int
            -- Such as a cable car's station on a glacier, where the network has no path.
            OR nearest.minutes IS NULL AND rule.nearest_serves THEN nearest.id
          ELSE quickest.id END
        WHERE rule.nearest_serves OR quickest.minutes <= ${MAX_STOP_WALK_MIN}::int
      )
      SELECT (SELECT distance FROM nearest) AS nearest_m, stop.id AS stop_id, stop.distance AS stop_m,
        ARRAY(
          SELECT next.id FROM candidate AS next
          WHERE next.id <> stop.id AND ${serves(sql`next`, MAX_NEXT_STOP_DISTANCE_M)}
            AND coalesce(next.minutes <= ${MAX_STOP_WALK_MIN}::int, true)
          ORDER BY next.minutes, next.distance, next.id
          LIMIT ${MAX_NEXT_STOPS}::int
        ) AS next_ids
      FROM (SELECT 1) AS one LEFT JOIN stop ON true
    ) AS near ON true
    LEFT JOIN LATERAL (
      SELECT candidate.id, candidate.elevation_m, candidate.distance FROM (
        SELECT s.id, s.elevation_m, round(ST_Distance(s.position::geography, n2.position::geography))::int AS distance
        FROM ${stops} AS s
        WHERE NOT s.has_timetable
        ORDER BY s.position <-> n2.position
        LIMIT 8
      ) AS candidate
      ORDER BY candidate.distance
      LIMIT 1
    ) AS untimed ON true
    WHERE n.id = n2.id ${source === undefined ? sql`` : sql`AND n.source = ${source}`}
  `);
}

/** The columns an import sets; the rest of a leg's row is the database's. */
const LEG_COLUMNS = [
  "title",
  "lang",
  "titles",
  "url",
  "approach_url",
  "route_type",
  "one_way",
  "ascent_m",
  "descent_m",
  "highest_point_m",
  "climb_from_m",
  "climb_from_name",
  "climb_with_lift",
  "ascent_min",
  "descent_min",
  "walking_min",
  "walking_back_min",
  "distance_km",
  "surface",
  "aspects",
  "ski_styles",
  "grade_scale",
  "grade_label",
  "grade_original",
  "grade_rank",
  "waypoint_order",
  "waypoint_order_method",
  "updated_at",
];

const round = (value: number | null) => (value === null ? null : Math.round(value));

/** The nodes of a leg's waypoint order and its method; null when it has none or one of its places has no node. */
function waypointOrderOf(order: ImportedLeg["waypointOrder"], nodeOf: ReadonlyMap<string, number>) {
  const ids = order?.externalIds.map((externalId) => nodeOf.get(externalId));
  return order && ids?.every((id) => id !== undefined)
    ? { waypointOrder: ids, waypointOrderMethod: order.method }
    : { waypointOrder: null, waypointOrderMethod: null };
}

/**
 * Upserts `mapped` as the source's tours (with the nodes `writePlaces` wrote), with
 * their links to the source's records, their lines, where they start and end and which points they pass,
 * and one itinerary per leg; deletes the source's other legs. Then finds the same tours anew,
 * over all sources.
 */
export async function writeLegs(
  db: Db,
  source: TourSource,
  mapped: readonly ImportedLeg[],
  hasStop: (externalId: string) => boolean,
  now: Date,
): Promise<void> {
  const tours = mapped.map((leg) => preferStops(leg, hasStop));
  const nodeRows = await db
    .select({ id: nodes.id, externalId: nodes.externalId })
    .from(nodes)
    .where(eq(nodes.source, source));
  const nodeOf = new Map(nodeRows.map((row) => [row.externalId, row.id]));

  const legIds: number[] = [];
  const linkRows: (typeof legLinks.$inferInsert)[] = [];
  const lineRows: (typeof legLines.$inferInsert)[] = [];
  const accessRows: { legId: number; nodeId: number }[] = [];
  const pointRows: { legId: number; nodeId: number }[] = [];
  for (const chunk of chunks(tours)) {
    const rows = await db
      .insert(legs)
      .values(
        chunk.map((leg) => ({
          source,
          externalId: leg.record.externalId,
          kind: "day-tour" as const,
          activity: leg.activity,
          title: leg.title,
          lang: leg.lang,
          titles: leg.titles ?? null,
          url: leg.url,
          approachUrl: leg.approachUrl ?? null,
          routeType: leg.routeType,
          oneWay: leg.oneWay,
          ascentM: round(leg.ascentM),
          descentM: round(leg.descentM),
          highestPointM: round(leg.highestPointM),
          climbFromM: round(leg.climbFrom?.elevationM ?? null),
          climbFromName: leg.climbFrom?.name ?? null,
          climbWithLift: leg.climbFrom?.withLift ?? null,
          ascentMin: leg.stated?.ascentMin ?? null,
          descentMin: leg.stated?.descentMin ?? null,
          walkingMin: leg.stated?.walkingMin ?? null,
          walkingBackMin: leg.stated?.walkingBackMin ?? null,
          distanceKm: leg.stated?.distanceKm ?? null,
          surface: leg.surface ?? null,
          aspects: leg.aspects,
          skiStyles: leg.skiStyles ?? [],
          gradeScale: leg.grade?.value.scale ?? null,
          gradeLabel: leg.grade?.value.label ?? null,
          gradeOriginal: leg.grade?.value.original ?? null,
          gradeRank: leg.grade?.value.rank ?? null,
          ...waypointOrderOf(leg.waypointOrder, nodeOf),
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [legs.source, legs.externalId, legs.activity],
        set: Object.fromEntries(LEG_COLUMNS.map((column) => [camel(column), excluded(column)])),
      })
      .returning({ id: legs.id });
    rows.forEach((row, i) => {
      const leg = chunk[i];
      if (!leg) {
        return;
      }
      legIds.push(row.id);
      linkRows.push({ legId: row.id, source, kind: leg.record.kind, externalId: leg.record.externalId, url: leg.url });
      if (leg.line) {
        lineRows.push({
          legId: row.id,
          source,
          line: simplifyLine(leg.line),
          hasElevation: leg.line.every((vertex) => vertex.elevationM !== null),
        });
      }
      for (const place of leg.accessPoints) {
        const nodeId = nodeOf.get(place.externalId);
        if (nodeId !== undefined) {
          accessRows.push({ legId: row.id, nodeId });
        }
      }
      for (const place of leg.points) {
        const nodeId = nodeOf.get(place.externalId);
        if (nodeId !== undefined) {
          pointRows.push({ legId: row.id, nodeId });
        }
      }
    });
  }
  await db.delete(legs).where(and(eq(legs.source, source), notInArray(legs.id, legIds)));

  // The links, lines, starts and ends, and points of the legs kept, written anew. Links and
  // lines of other sources to these legs stay.
  for (const chunk of chunks(legIds)) {
    await db.delete(legLinks).where(and(inArray(legLinks.legId, chunk), eq(legLinks.source, source)));
    await db.delete(legLines).where(and(inArray(legLines.legId, chunk), eq(legLines.source, source)));
    await db.delete(legAccessPoints).where(inArray(legAccessPoints.legId, chunk));
    await db.delete(legPoints).where(inArray(legPoints.legId, chunk));
  }
  for (const chunk of chunks(linkRows)) {
    await db.insert(legLinks).values(chunk);
  }
  for (const chunk of chunks(lineRows)) {
    await db.insert(legLines).values(chunk);
  }
  for (const chunk of chunks(accessRows)) {
    await db.insert(legAccessPoints).values(chunk);
  }
  for (const chunk of chunks(pointRows)) {
    await db.insert(legPoints).values(chunk);
  }

  // One itinerary per leg (a day tour); itineraries left without legs go.
  await db.execute(sql`
    WITH missing AS (
      SELECT l.id AS leg_id, l.activity, nextval(pg_get_serial_sequence('itineraries', 'id')) AS itinerary_id
      FROM legs AS l
      WHERE l.kind = 'day-tour' AND NOT EXISTS (SELECT 1 FROM itinerary_legs AS il WHERE il.leg_id = l.id)
    ), created AS (
      INSERT INTO itineraries (id, activity, days) SELECT itinerary_id, activity, 1 FROM missing
    )
    INSERT INTO itinerary_legs (itinerary_id, position, day, leg_id) SELECT itinerary_id, 1, 1, leg_id FROM missing
  `);
  await db.execute(
    sql`DELETE FROM itineraries AS i WHERE NOT EXISTS (SELECT 1 FROM itinerary_legs AS il WHERE il.itinerary_id = i.id)`,
  );

  await mergeSameTours(db);
}

function camel(column: string): string {
  return column.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}
