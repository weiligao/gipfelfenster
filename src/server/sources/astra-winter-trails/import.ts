import "server-only";
import { mapTrails, type TrailSource } from "@/lib/sources/astra-winter-trails/trail";
import { gainsHut, type NamedPlaces } from "@/lib/tours/named-places";
import type { Db } from "@/server/db/query";
import { replaceTours } from "@/server/tours/replace";

export interface TrailsResult {
  importedAt: string;
  tours: number;
  /** Those with a stop near their ends. */
  withStops: number;
  /** Those with a hut abroad that swisstopo and the source don't have. */
  withHutAbroad: number;
}

/**
 * The import of ASTRA's signposted snowshoe or winter hiking trails (see docs/ARCHITECTURE.md): replaces the source's records and
 * tours with the file's, in one transaction, so a file that can't be read or mapped changes nothing.
 * The stops come from the Camptocamp import.
 */
export async function runTrailsImport({
  db,
  source,
  trails,
  places,
  now = () => new Date(),
}: {
  db: Db;
  source: TrailSource;
  trails: readonly unknown[];
  /** The summits, passes, huts and stops that name places on the trails. */
  places: NamedPlaces;
  now?: () => Date;
}): Promise<TrailsResult> {
  const at = now();
  const mapped = mapTrails(source, trails, places, at.toISOString());
  if (mapped.length === 0) {
    // An empty table would delete every trail.
    throw new Error("The file has no trails; nothing was changed.");
  }
  const withHutAbroad = mapped.filter(({ leg }) => gainsHut(leg, places)).length;
  return replaceTours(db, source, mapped, at, (counts) => ({ importedAt: at.toISOString(), ...counts, withHutAbroad }));
}
