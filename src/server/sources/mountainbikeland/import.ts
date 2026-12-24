import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { mapStages } from "@/lib/sources/mountainbikeland/stage";
import { withStops } from "@/lib/tours/imported";
import { chunks, excluded } from "@/server/db/batch";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { sourceRecords } from "@/server/db/schema";
import { writeLegs, writePlaces } from "@/server/tours/store";

const SOURCE = "mountainbikeland" as const;

export interface MountainbikelandResult {
  importedAt: string;
  /** Stages and one-stage routes in the file. */
  stages: number;
  /** Those with a stop near their ends: the tours. */
  tours: number;
}

/**
 * The Mountainbikeland import (see docs/ARCHITECTURE.md): replaces the source's records and
 * tours with the file's, in one transaction, so a file that can't be read or mapped changes
 * nothing. The stops come from the Camptocamp import.
 */
export async function runMountainbikelandImport({
  db,
  data,
  now = () => new Date(),
}: {
  db: Db;
  data: { routes: readonly unknown[]; stages: readonly unknown[] };
  now?: () => Date;
}): Promise<MountainbikelandResult> {
  const at = now();
  const mapped = mapStages(data.routes, data.stages, at.toISOString());
  if (mapped.length === 0) {
    // The two tables no longer share their route numbers: every tour would be deleted.
    throw new Error("No stage belongs to a route; nothing was changed.");
  }
  return db.transaction(async (tx) => {
    for (const chunk of chunks(mapped)) {
      await tx
        .insert(sourceRecords)
        .values(
          chunk.map(({ leg, attributes }) => ({
            source: SOURCE,
            kind: leg.record.kind,
            externalId: leg.record.externalId,
            // The source has no versions.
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
        eq(sourceRecords.source, SOURCE),
        notInArray(
          sourceRecords.externalId,
          mapped.map(({ leg }) => leg.record.externalId),
        ),
      ),
    );
    const legs = mapped.map(({ leg }) => leg);
    const stopOf = await writePlaces(tx, SOURCE, legs, at);
    const dayLegs = legs.flatMap((leg) => {
      const result = withStops(leg, stopOf);
      return result.ok ? [result.leg] : [];
    });
    await writeLegs(tx, SOURCE, dayLegs, at);
    const result = { importedAt: at.toISOString(), stages: mapped.length, tours: dayLegs.length };
    await setMeta(tx, SOURCE, result, at);
    return result;
  });
}
