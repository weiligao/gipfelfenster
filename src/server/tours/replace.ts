import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { hasTransport, type ImportedLeg } from "@/lib/tours/imported";
import type { TourSource } from "@/lib/tours/sources";
import { chunks, excluded } from "@/server/db/batch";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { sourceRecords } from "@/server/db/schema";
import { writeLegs, writePlaces } from "./store";

/** A tour of a source that comes as a file, with its record's attributes as the source gives them. */
export interface FileTour {
  attributes: Record<string, unknown>;
  leg: ImportedLeg;
}

/** A record of the source that is no tour. */
export interface OtherRecord {
  kind: string;
  externalId: string;
  payload: unknown;
}

/**
 * Replaces a source's records and tours with those of its file, in one transaction, and writes what
 * `result` makes of the number of tours and of those with stops at their ends to the
 * source's `meta` row. `others` are its records besides the tours'. The stops come from the Camptocamp import.
 */
export async function replaceTours<Result>(
  db: Db,
  source: TourSource,
  mapped: readonly FileTour[],
  at: Date,
  result: (counts: { tours: number; withStops: number }) => Result,
  others: readonly OtherRecord[] = [],
): Promise<Result> {
  return db.transaction(async (tx) => {
    for (const chunk of chunks(mapped)) {
      await tx
        .insert(sourceRecords)
        .values(
          chunk.map(({ leg, attributes }) => ({
            source,
            kind: leg.record.kind,
            externalId: leg.record.externalId,
            // The files have no versions.
            version: 1,
            payload: attributes,
            fetchedAt: at,
          })),
        )
        .onConflictDoUpdate({
          target: [sourceRecords.source, sourceRecords.kind, sourceRecords.externalId],
          set: { payload: excluded("payload"), fetchedAt: excluded("fetched_at") },
        });
    }
    await tx.delete(sourceRecords).where(
      and(
        eq(sourceRecords.source, source),
        notInArray(
          sourceRecords.externalId,
          mapped.map(({ leg }) => leg.record.externalId),
        ),
      ),
    );
    for (const chunk of chunks(others)) {
      await tx.insert(sourceRecords).values(chunk.map((record) => ({ ...record, source, version: 1, fetchedAt: at })));
    }
    const legs = mapped.map(({ leg }) => leg);
    const hasStop = await writePlaces(tx, source, legs, at);
    await writeLegs(tx, source, legs, hasStop, at);
    const withStops = legs.filter((leg) => hasTransport(leg, hasStop)).length;
    const value = result({ tours: legs.length, withStops });
    await setMeta(tx, source, value, at);
    return value;
  });
}
