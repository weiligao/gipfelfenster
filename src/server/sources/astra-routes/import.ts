import "server-only";
import { mapStages, type AstraSource } from "@/lib/sources/astra-routes/stage";
import type { NamedPlaces } from "@/lib/tours/named-places";
import type { Db } from "@/server/db/query";
import { replaceTours } from "@/server/tours/replace";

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
  places,
  now = () => new Date(),
}: {
  db: Db;
  source: AstraSource;
  data: { routes: readonly unknown[]; stages: readonly unknown[] };
  /** The summits, passes, huts and stops that name places on the routes. */
  places: NamedPlaces;
  now?: () => Date;
}): Promise<AstraResult> {
  const at = now();
  const mapped = mapStages(source, data.routes, data.stages, places, at.toISOString());
  if (mapped.length === 0) {
    // The two tables no longer share their route numbers: every tour would be deleted.
    throw new Error("No stage belongs to a route; nothing was changed.");
  }
  return replaceTours(db, source, mapped, at, (tours) => ({
    importedAt: at.toISOString(),
    stages: mapped.length,
    tours,
  }));
}
