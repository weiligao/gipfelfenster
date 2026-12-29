import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { toursWithApproaches } from "@/lib/sources/camptocamp/approaches";
import type { RouteMapping } from "@/lib/sources/camptocamp/route";
import { coverageOf, type Coverage } from "@/lib/sources/camptocamp/day-tours";
import type { OfficialStop } from "@/lib/sources/bav/stops";
import type { Stop } from "@/lib/sources/gtfs/stops";
import type { StoredVersion } from "@/lib/sources/camptocamp/plan";
import { chunks, excluded, point } from "@/server/db/batch";
import type { Db } from "@/server/db/query";
import { sourceRecords, stops } from "@/server/db/schema";
import { assignStops, writeLegs, writePlaces } from "@/server/tours/store";

/** Database writes and reads of the Camptocamp import. Works with any Postgres driver Drizzle supports. */

const SOURCE = "camptocamp" as const;

/**
 * Replaces the stops with the feed's: updates those still there, deletes the rest. Then finds every place's stops anew,
 * also those of the sources whose own imports are weeks apart.
 *
 * `official`: the Federal Office of Transport's; those the feed has too are the feed's, with the elevation it lacks.
 * Returns how many the feed lacks.
 */
export async function replaceStops(
  db: Db,
  feed: readonly Stop[],
  now: Date,
  official: readonly OfficialStop[] = [],
): Promise<number> {
  const timed = new Set(feed.map(({ id }) => id));
  const elevations = new Map(official.map(({ id, elevationM }) => [id, elevationM]));
  const untimed = official.filter(({ id }) => !timed.has(id));
  await db.transaction(async (tx) => {
    for (const chunk of chunks([...feed, ...untimed])) {
      await tx
        .insert(stops)
        .values(
          chunk.map((stop) => ({
            id: stop.id,
            name: stop.name,
            position: point(stop.lon, stop.lat),
            hasTimetable: timed.has(stop.id),
            elevationM: elevations.get(stop.id) ?? null,
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: stops.id,
          set: {
            name: excluded("name"),
            position: excluded("position"),
            hasTimetable: excluded("has_timetable"),
            elevationM: excluded("elevation_m"),
            updatedAt: excluded("updated_at"),
          },
        });
    }
    await tx.delete(stops).where(sql`${stops.updatedAt} < ${now}`);
    await assignStops(tx);
  });
  return untimed.length;
}

/** What `source_records` keeps of Camptocamp: routes, and the crags of climbs without a start. */
type RecordKind = "route" | "crag";

/** Document ID → stored version, for every Camptocamp record of a kind. */
export async function recordVersions(db: Db, kind: RecordKind): Promise<Map<number, StoredVersion>> {
  const rows = await db
    .select({ id: sourceRecords.externalId, version: sourceRecords.version, withdrawnAt: sourceRecords.withdrawnAt })
    .from(sourceRecords)
    .where(and(eq(sourceRecords.source, SOURCE), eq(sourceRecords.kind, kind)));
  return new Map(rows.map((row) => [Number(row.id), { version: row.version, withdrawn: row.withdrawnAt !== null }]));
}

export interface SourceRecord {
  id: number;
  version: number;
  /** Already trimmed (`trimRoute`, `trimCrag`): nothing personal. */
  payload: unknown;
  fetchedAt: Date;
}

export async function saveRecord(db: Db, kind: RecordKind, record: SourceRecord): Promise<void> {
  const values = {
    source: SOURCE,
    kind,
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

/** Marks records as withdrawn; they stay. */
export async function withdrawRecords(db: Db, kind: RecordKind, ids: readonly number[], at: Date): Promise<void> {
  for (const chunk of chunks(ids)) {
    await db
      .update(sourceRecords)
      .set({ withdrawnAt: at })
      .where(
        and(
          eq(sourceRecords.source, SOURCE),
          eq(sourceRecords.kind, kind),
          inArray(
            sourceRecords.externalId,
            chunk.map((id) => String(id)),
          ),
        ),
      );
  }
}

export async function activeRecords(db: Db, kind: RecordKind): Promise<{ payload: unknown; fetchedAt: Date }[]> {
  return db
    .select({ payload: sourceRecords.payload, fetchedAt: sourceRecords.fetchedAt })
    .from(sourceRecords)
    .where(and(eq(sourceRecords.source, SOURCE), eq(sourceRecords.kind, kind), isNull(sourceRecords.withdrawnAt)));
}

/**
 * Rebuilds the tours from the mapped routes, in one transaction (`src/server/tours/store.ts`):
 * their places with the nearest stops, then the legs.
 */
export async function writeDayTours(db: Db, mappings: readonly RouteMapping[], now: Date): Promise<Coverage> {
  return db.transaction(async (tx) => {
    const mapped = toursWithApproaches(mappings);
    const hasStop = await writePlaces(tx, SOURCE, mapped, now);
    await writeLegs(tx, SOURCE, mapped, hasStop, now);
    return coverageOf(mappings, mapped, hasStop);
  });
}
