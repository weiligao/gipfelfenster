import "server-only";
import { and, eq, inArray, isNotNull, ne, notInArray, sql } from "drizzle-orm";
import { MAX_STOP_DISTANCE_M, preferStops, type ImportedEnd, type ImportedLeg } from "@/lib/tours/imported";
import { simplifyLine } from "@/lib/tours/line";
import { routePoints, type RoutePoint } from "@/lib/tours/route-points";
import type { TourSource } from "@/lib/tours/sources";
import { chunks, excluded, point } from "@/server/db/batch";
import type { Db } from "@/server/db/query";
import { mergeSameTours } from "./merge";
import { legAccessPoints, legLines, legLinks, legPoints, legRoutePoints, legs, nodes, stops } from "@/server/db/schema";

/**
 * Writes one source's legs and places, whichever source it is. An import calls `writePlaces`
 * with every leg it mapped, then `writeLegs` with the same and what it returned, all in one
 * transaction (pass it as `db`). IDs of legs and nodes that are still there stay the same; the
 * rest of that source's are deleted.
 */

/**
 * Upserts the access points, summits, passes, huts, crags and waterfalls of `mapped`, once each,
 * deletes the source's other nodes (but not those along a line, which `writeLegs` keeps), and finds each place's nearest stop. Returns whether
 * a place, by its external ID, has one within `MAX_STOP_DISTANCE_M`.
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
  await db
    .delete(nodes)
    .where(and(eq(nodes.source, source), ne(nodes.kind, "route-point"), notInArray(nodes.id, nodeIds)));

  // Nearest stop of each place: the closest of the 8 nearest by the index, measured on the
  // ellipsoid. Of points too, since a tour can start at one.
  await db.execute(sql`
    UPDATE ${nodes} AS n
    SET nearest_stop_m = near.distance,
      stop_id = CASE WHEN near.distance <= ${MAX_STOP_DISTANCE_M} THEN near.id END,
      stop_distance_m = CASE WHEN near.distance <= ${MAX_STOP_DISTANCE_M} THEN near.distance END
    FROM ${nodes} AS n2
    LEFT JOIN LATERAL (
      SELECT candidate.id, candidate.distance FROM (
        SELECT s.id, round(ST_Distance(s.position::geography, n2.position::geography))::int AS distance
        FROM ${stops} AS s
        ORDER BY s.position <-> n2.position
        LIMIT 8
      ) AS candidate
      ORDER BY candidate.distance
      LIMIT 1
    ) AS near ON true
    WHERE n.id = n2.id AND n.source = ${source} AND n.kind <> 'route-point'
  `);
  const rows = await db
    .select({ externalId: nodes.externalId })
    .from(nodes)
    .where(and(eq(nodes.source, source), isNotNull(nodes.stopId)));
  const withStop = new Set(rows.map(({ externalId }) => externalId));
  return (externalId) => withStop.has(externalId);
}

/** The columns an import sets; the rest of a leg's row is the database's. */
const LEG_COLUMNS = [
  "title",
  "lang",
  "url",
  "route_type",
  "one_way",
  "days",
  "ascent_m",
  "descent_m",
  "highest_point_m",
  "ascent_km",
  "descent_km",
  "horizontal_km_method",
  "aspects",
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
          url: leg.url,
          routeType: leg.routeType,
          oneWay: leg.oneWay,
          days: leg.days,
          ascentM: round(leg.ascentM),
          descentM: round(leg.descentM),
          highestPointM: round(leg.highestPointM),
          ascentKm: leg.horizontalKm?.value.ascent ?? null,
          descentKm: leg.horizontalKm?.value.descent ?? null,
          horizontalKmMethod: leg.horizontalKm ? (leg.horizontalKm.method as "parsed" | "calculated") : null,
          aspects: leg.aspects,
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

  await writeRoutePoints(db, source, tours, legIds, now);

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

/**
 * Upserts the places along the legs' lines that need a forecast of their own, once for all
 * legs of a record, links them to their legs (`legIds`, in the order of `tours`) and deletes
 * the source's other ones.
 */
async function writeRoutePoints(
  db: Db,
  source: TourSource,
  tours: readonly ImportedLeg[],
  legIds: readonly number[],
  now: Date,
): Promise<void> {
  const places = new Map<string, RoutePoint>();
  const links: { legId: number; externalId: string }[] = [];
  tours.forEach((leg, i) => {
    const legId = legIds[i];
    const waypoints = [...leg.accessPoints, ...leg.points];
    const start = waypoints.find((place) => place.externalId === leg.waypointOrder?.externalIds[0]) ?? waypoints[0];
    if (!leg.line || !start || legId === undefined) {
      return;
    }
    const positions = waypoints.map(({ position, elevationM }) => ({ ...position, elevationM }));
    for (const place of routePoints(leg.line, positions, start.position)) {
      const externalId = `${leg.record.kind}-${leg.record.externalId}-km-${place.km}`;
      places.set(externalId, place);
      links.push({ legId, externalId });
    }
  });
  const nodeOf = new Map<string, number>();
  for (const chunk of chunks([...places])) {
    const rows = await db
      .insert(nodes)
      .values(
        chunk.map(([externalId, { km, position, elevationM }]) => ({
          kind: "route-point" as const,
          name: String(km),
          elevationM: round(elevationM),
          position: point(position.lon, position.lat),
          source,
          externalId,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [nodes.source, nodes.externalId],
        set: {
          name: excluded("name"),
          elevationM: excluded("elevation_m"),
          position: excluded("position"),
          updatedAt: excluded("updated_at"),
        },
      })
      .returning({ id: nodes.id, externalId: nodes.externalId });
    rows.forEach((row) => nodeOf.set(row.externalId, row.id));
  }
  await db
    .delete(nodes)
    .where(and(eq(nodes.source, source), eq(nodes.kind, "route-point"), notInArray(nodes.id, [...nodeOf.values()])));
  for (const chunk of chunks(legIds)) {
    await db.delete(legRoutePoints).where(inArray(legRoutePoints.legId, chunk));
  }
  const rows = links.flatMap(({ legId, externalId }) => {
    const nodeId = nodeOf.get(externalId);
    return nodeId === undefined ? [] : [{ legId, nodeId }];
  });
  for (const chunk of chunks(rows)) {
    await db.insert(legRoutePoints).values(chunk);
  }
}

function camel(column: string): string {
  return column.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}
