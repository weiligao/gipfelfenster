import "server-only";
import type { Vertex } from "@/lib/sources/geopackage";
import { mapRoute, type SwisstopoRoute } from "@/lib/sources/swisstopo-routes/tour";
import type { NamedPlaces } from "@/lib/tours/named-places";
import type { Db } from "@/server/db/query";
import { replaceTours } from "@/server/tours/replace";

export interface SwisstopoResult {
  importedAt: string;
  /** Routes with a page in the SAC's route portal. */
  tours: number;
  /** Those with a stop near their ends, or near their start where the way down isn't drawn. */
  withStops: number;
  /** Those of which only the target is known: the line has a gap or leaves the elevation model. */
  withoutStart: number;
}

/**
 * The import of swisstopo's and the SAC's ski and snowshoe routes (see docs/ARCHITECTURE.md): replaces
 * the source's records and tours with the files', in one transaction, so files that can't be
 * read or mapped change nothing.
 */
export async function runSwisstopoImport({
  db,
  routes,
  elevationsOf,
  places,
  now = () => new Date(),
}: {
  db: Db;
  routes: readonly SwisstopoRoute[];
  /** The elevations of places, from the elevation model. */
  elevationsOf: (places: readonly Vertex[]) => Promise<(number | null)[]>;
  /** The summits, passes, huts and stops that name places on the routes. */
  places: NamedPlaces;
  now?: () => Date;
}): Promise<SwisstopoResult> {
  const at = now();
  const elevations = await elevationsOf(routes.flatMap((route) => route.parts.flat()));
  let from = 0;
  const mapped = routes.map((route) => {
    const to = from + route.parts.flat().length;
    const tour = mapRoute(route, elevations.slice(from, to), places, at.toISOString());
    from = to;
    return tour;
  });
  const withoutStart = mapped.filter(({ leg }) => leg.accessPoints.length === 0).length;
  if (withoutStart === mapped.length) {
    // Lines and elevation model no longer fit together: every tour would lose its start.
    throw new Error("No route could be placed on its line; nothing was changed.");
  }
  return replaceTours(db, "swisstopo", mapped, at, (counts) => ({
    importedAt: at.toISOString(),
    ...counts,
    withoutStart,
  }));
}
