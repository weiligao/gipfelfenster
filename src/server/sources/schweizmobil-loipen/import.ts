import "server-only";
import type { SkiStyle } from "@/lib/ski-styles";
import { mapTrails } from "@/lib/sources/schweizmobil-loipen/trail";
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
  /** Those whose style is known. */
  withStyle: number;
}

/**
 * The import of SchweizMobil's cross-country trails (see docs/ARCHITECTURE.md): replaces the source's records and tours
 * with the file's, in one transaction, so a file that can't be read or mapped changes nothing.
 * The stops come from the Camptocamp import.
 */
export async function runTrailsImport({
  db,
  trails,
  places,
  styles,
  now = () => new Date(),
}: {
  db: Db;
  trails: readonly unknown[];
  /** The summits, passes, huts and stops that name places on the trails. */
  places: NamedPlaces;
  /** Each trail's styles by its number. */
  styles: ReadonlyMap<string, SkiStyle[]>;
  now?: () => Date;
}): Promise<TrailsResult> {
  const at = now();
  const mapped = mapTrails(trails, { places, styles, asOf: at.toISOString() });
  if (mapped.length === 0) {
    // An empty table would delete every trail.
    throw new Error("The file has no trails; nothing was changed.");
  }
  const withStyle = mapped.filter(({ leg }) => leg.skiStyles?.length).length;
  if (withStyle === 0) {
    // The style filter would find nothing.
    throw new Error("No trail has a style; nothing was changed.");
  }
  const withHutAbroad = mapped.filter(({ leg }) => gainsHut(leg, places)).length;
  return replaceTours(db, "cross_country_trails", mapped, at, (counts) => ({
    importedAt: at.toISOString(),
    ...counts,
    withHutAbroad,
    withStyle,
  }));
}
