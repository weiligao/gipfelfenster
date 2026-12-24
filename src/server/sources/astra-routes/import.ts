import "server-only";
import { and, eq, notInArray } from "drizzle-orm";
import { mapStages, type AstraSource } from "@/lib/sources/astra-routes/stage";
import { withStops } from "@/lib/tours/imported";
import { chunks, excluded } from "@/server/db/batch";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { sourceRecords } from "@/server/db/schema";
import { writeLegs, writePlaces } from "@/server/tours/store";

export interface AstraResult {
  importedAt: string;
  /** Stages and one-stage routes in the file. */
  stages: number;
  /** Those with a stop near their ends: the tours. */
  tours: number;
}

/**
 * The import of ASTRA's signposted routes (see docs/ARCHITECTURE.md): replaces the source's records and
 * tours with the file's, in one transaction, so a file that can't be read or mapped changes
 * nothing. The stops come from the Camptocamp import.
 */
export async function runAstraImport({
  db,
  source,
  data,
  now = () => new Date(),
}: {
  db: Db;
  source: AstraSource;
  data: { routes: readonly unknown[]; stages: readonly unknown[] };
  now?: () => Date;
}): Promise<AstraResult> {
  const at = now();
  const mapped = mapStages(source, data.routes, data.stages, at.toISOString());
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
            source,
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
        eq(sourceRecords.source, source),
        notInArray(
          sourceRecords.externalId,
          mapped.map(({ leg }) => leg.record.externalId),
        ),
      ),
    );
    const legs = mapped.map(({ leg }) => leg);
    const stopOf = await writePlaces(tx, source, legs, at);
    const dayLegs = legs.flatMap((leg) => {
      const result = withStops(leg, stopOf);
      return result.ok ? [result.leg] : [];
    });
    await writeLegs(tx, source, dayLegs, at);
    const result = { importedAt: at.toISOString(), stages: mapped.length, tours: dayLegs.length };
    await setMeta(tx, source, result, at);
    return result;
  });
}
