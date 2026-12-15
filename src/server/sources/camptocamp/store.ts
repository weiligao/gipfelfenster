import "server-only";
import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { RouteMapping, RoutePoint } from "@/lib/sources/camptocamp/route";
import {
  coverageOf,
  MAX_STOP_DISTANCE_M,
  routeOutcome,
  type Coverage,
  type NearestStop,
} from "@/lib/sources/camptocamp/day-tours";
import type { Stop } from "@/lib/sources/gtfs/stops";
import type { StoredVersion } from "@/lib/sources/camptocamp/plan";
import type { Db } from "@/server/db/query";
import { legAccessPoints, legPoints, legs, nodes, sourceRecords, stops } from "@/server/db/schema";

/** Database writes and reads of the Camptocamp import. Works with any Postgres driver Drizzle supports. */

const SOURCE = "camptocamp" as const;
/** Rows per INSERT, well below Postgres's limit of 65,535 parameters per statement. */
const CHUNK = 500;

function chunks<T>(items: readonly T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

const point = (lon: number, lat: number) => sql`ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)`;
const excluded = (column: string) => sql.raw(`excluded."${column}"`);

/** Replaces the stops with the feed's: updates those still there, deletes the rest. */
export async function replaceStops(db: Db, feed: readonly Stop[], now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    for (const chunk of chunks(feed)) {
      await tx
        .insert(stops)
        .values(
          chunk.map((stop) => ({ id: stop.id, name: stop.name, position: point(stop.lon, stop.lat), updatedAt: now })),
        )
        .onConflictDoUpdate({
          target: stops.id,
          set: { name: excluded("name"), position: excluded("position"), updatedAt: excluded("updated_at") },
        });
    }
    await tx.delete(stops).where(sql`${stops.updatedAt} < ${now}`);
  });
}

/** Route ID → stored version, for every Camptocamp route record. */
export async function routeVersions(db: Db): Promise<Map<number, StoredVersion>> {
  const rows = await db
    .select({ id: sourceRecords.externalId, version: sourceRecords.version, withdrawnAt: sourceRecords.withdrawnAt })
    .from(sourceRecords)
    .where(and(eq(sourceRecords.source, SOURCE), eq(sourceRecords.kind, "route")));
  return new Map(rows.map((row) => [Number(row.id), { version: row.version, withdrawn: row.withdrawnAt !== null }]));
}

export interface RouteRecord {
  id: number;
  version: number;
  /** Already trimmed (`trimRoute`): nothing personal. */
  payload: unknown;
  fetchedAt: Date;
}

export async function saveRoute(db: Db, record: RouteRecord): Promise<void> {
  const values = {
    source: SOURCE,
    kind: "route",
    externalId: String(record.id),
    version: record.version,
    payload: record.payload,
    fetchedAt: record.fetchedAt,
    withdrawnAt: null,
  } as const;
  await db
    .insert(sourceRecords)
    .values(values)
    .onConflictDoUpdate({
      target: [sourceRecords.source, sourceRecords.kind, sourceRecords.externalId],
      set: { version: values.version, payload: values.payload, fetchedAt: values.fetchedAt, withdrawnAt: null },
    });
}

/** Marks routes as withdrawn; their records stay. */
export async function withdrawRoutes(db: Db, ids: readonly number[], at: Date): Promise<void> {
  for (const chunk of chunks(ids)) {
    await db
      .update(sourceRecords)
      .set({ withdrawnAt: at })
      .where(
        and(
          eq(sourceRecords.source, SOURCE),
          eq(sourceRecords.kind, "route"),
          inArray(
            sourceRecords.externalId,
            chunk.map((id) => String(id)),
          ),
        ),
      );
  }
}

export async function activeRoutes(db: Db): Promise<{ payload: unknown; fetchedAt: Date }[]> {
  return db
    .select({ payload: sourceRecords.payload, fetchedAt: sourceRecords.fetchedAt })
    .from(sourceRecords)
    .where(and(eq(sourceRecords.source, SOURCE), eq(sourceRecords.kind, "route"), isNull(sourceRecords.withdrawnAt)));
}

/**
 * Rebuilds the day tours from the mapped routes, in one transaction: access points (with
 * their nearest stop), summits, passes and huts, legs, where they start and end and which points
 * they pass, and one itinerary per leg. IDs of legs and nodes that are still there stay the
 * same; the rest is deleted.
 */
export async function writeDayTours(db: Db, mappings: readonly RouteMapping[], now: Date): Promise<Coverage> {
  return db.transaction(async (tx) => {
    // 1. Access points, summits, passes and huts, once each.
    type Waypoint = Omit<RoutePoint, "kind"> & { kind: "access-point" | RoutePoint["kind"] };
    const waypoints = new Map<number, Waypoint>();
    for (const mapping of mappings) {
      for (const tour of mapping.ok ? mapping.tours : []) {
        for (const place of tour.accessPoints) {
          waypoints.set(place.waypointId, { ...place, kind: "access-point" });
        }
        for (const place of tour.points) {
          waypoints.set(place.waypointId, place);
        }
      }
    }
    const nodeIds: number[] = [];
    for (const chunk of chunks([...waypoints.values()])) {
      const rows = await tx
        .insert(nodes)
        .values(
          chunk.map((waypoint) => ({
            kind: waypoint.kind,
            name: waypoint.name,
            elevationM: waypoint.elevationM === null ? null : Math.round(waypoint.elevationM),
            position: point(waypoint.position.lon, waypoint.position.lat),
            source: SOURCE,
            externalId: String(waypoint.waypointId),
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: [nodes.source, nodes.externalId],
          set: {
            kind: excluded("kind"),
            name: excluded("name"),
            elevationM: excluded("elevation_m"),
            position: excluded("position"),
            updatedAt: excluded("updated_at"),
          },
        })
        .returning({ id: nodes.id });
      nodeIds.push(...rows.map((row) => row.id));
    }
    await tx.delete(nodes).where(and(eq(nodes.source, SOURCE), notInArray(nodes.id, nodeIds)));

    // 2. Nearest stop of each access point: the closest of the 8 nearest by the index,
    // measured on the ellipsoid, if within the limit.
    await tx.execute(sql`
      UPDATE ${nodes} AS n
      SET stop_id = near.id, stop_distance_m = near.distance
      FROM ${nodes} AS n2
      LEFT JOIN LATERAL (
        SELECT candidate.id, candidate.distance FROM (
          SELECT s.id, round(ST_Distance(s.position::geography, n2.position::geography))::int AS distance
          FROM ${stops} AS s
          ORDER BY s.position <-> n2.position
          LIMIT 8
        ) AS candidate
        WHERE candidate.distance <= ${MAX_STOP_DISTANCE_M}
        ORDER BY candidate.distance
        LIMIT 1
      ) AS near ON true
      WHERE n.id = n2.id AND n.source = ${SOURCE} AND n.kind = 'access-point'
    `);
    const nodeRows = await tx
      .select({ id: nodes.id, externalId: nodes.externalId, stopId: nodes.stopId, distanceM: nodes.stopDistanceM })
      .from(nodes)
      .where(eq(nodes.source, SOURCE));
    const nodeByWaypoint = new Map(nodeRows.map((row) => [Number(row.externalId), row]));
    const stopOf = (waypointId: number): NearestStop | null => {
      const node = nodeByWaypoint.get(waypointId);
      return node?.stopId && node.distanceM !== null ? { stopId: node.stopId, distanceM: node.distanceM } : null;
    };

    // 3. Legs of the routes that keep enough stops.
    const outcomes = mappings.map((mapping) => routeOutcome(mapping, stopOf));
    const tours = outcomes.flatMap((outcome) => (outcome.ok ? outcome.tours : []));
    const legIds: number[] = [];
    const accessRows: { legId: number; nodeId: number }[] = [];
    const pointRows: { legId: number; nodeId: number }[] = [];
    for (const chunk of chunks(tours)) {
      const rows = await tx
        .insert(legs)
        .values(
          chunk.map((tour) => ({
            source: SOURCE,
            externalId: String(tour.routeId),
            kind: "day-tour" as const,
            activity: tour.activity,
            title: tour.title,
            lang: tour.lang,
            url: tour.url,
            routeType: tour.routeType,
            ascentM: tour.ascentM === null ? null : Math.round(tour.ascentM),
            descentM: tour.descentM === null ? null : Math.round(tour.descentM),
            highestPointM: tour.highestPointM === null ? null : Math.round(tour.highestPointM),
            ascentKm: tour.horizontalKm?.value.ascent ?? null,
            descentKm: tour.horizontalKm?.value.descent ?? null,
            horizontalKmMethod: tour.horizontalKm ? (tour.horizontalKm.method as "parsed" | "calculated") : null,
            aspects: tour.aspects,
            gradeScale: tour.grade?.value.scale ?? null,
            gradeLabel: tour.grade?.value.label ?? null,
            gradeOriginal: tour.grade?.value.original ?? null,
            gradeRank: tour.grade?.value.rank ?? null,
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: [legs.source, legs.externalId, legs.activity],
          set: Object.fromEntries(
            [
              "title",
              "lang",
              "url",
              "route_type",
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
              "updated_at",
            ].map((column) => [camel(column), excluded(column)]),
          ),
        })
        .returning({ id: legs.id });
      rows.forEach((row, i) => {
        legIds.push(row.id);
        for (const accessPoint of chunk[i]?.accessPoints ?? []) {
          const node = nodeByWaypoint.get(accessPoint.waypointId);
          if (node) {
            accessRows.push({ legId: row.id, nodeId: node.id });
          }
        }
        for (const place of chunk[i]?.points ?? []) {
          const node = nodeByWaypoint.get(place.waypointId);
          if (node) {
            pointRows.push({ legId: row.id, nodeId: node.id });
          }
        }
      });
    }
    await tx.delete(legs).where(and(eq(legs.source, SOURCE), notInArray(legs.id, legIds)));

    // 4. Where each leg starts and ends, and the summits, passes and huts on it.
    if (legIds.length > 0) {
      await tx.delete(legAccessPoints).where(inArray(legAccessPoints.legId, legIds));
      await tx.delete(legPoints).where(inArray(legPoints.legId, legIds));
    }
    for (const chunk of chunks(accessRows)) {
      await tx.insert(legAccessPoints).values(chunk);
    }
    for (const chunk of chunks(pointRows)) {
      await tx.insert(legPoints).values(chunk);
    }

    // 5. One itinerary per leg (a day tour); itineraries left without legs go.
    await tx.execute(sql`
      WITH missing AS (
        SELECT l.id AS leg_id, l.activity, nextval(pg_get_serial_sequence('itineraries', 'id')) AS itinerary_id
        FROM legs AS l
        WHERE l.kind = 'day-tour' AND NOT EXISTS (SELECT 1 FROM itinerary_legs AS il WHERE il.leg_id = l.id)
      ), created AS (
        INSERT INTO itineraries (id, activity, days) SELECT itinerary_id, activity, 1 FROM missing
      )
      INSERT INTO itinerary_legs (itinerary_id, position, day, leg_id) SELECT itinerary_id, 1, 1, leg_id FROM missing
    `);
    await tx.execute(
      sql`DELETE FROM itineraries AS i WHERE NOT EXISTS (SELECT 1 FROM itinerary_legs AS il WHERE il.itinerary_id = i.id)`,
    );

    return coverageOf(outcomes);
  });
}

function camel(column: string): string {
  return column.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());
}
