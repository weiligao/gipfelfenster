import "server-only";
import type { Vertex } from "@/lib/sources/geopackage";
import { mapRoute, type LeftOut, type SwisstopoRoute } from "@/lib/sources/swisstopo-routes/tour";
import type { NamedPlaces } from "@/lib/tours/named-places";
import type { Db } from "@/server/db/query";
import { replaceTours } from "@/server/tours/replace";

export interface SwisstopoResult {
  importedAt: string;
  /** Routes with a page in the SAC's route portal. */
  routes: number;
  leftOut: Partial<Record<LeftOut, number>>;
  /** Those with a stop near their ends: the tours. */
  tours: number;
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
  const leftOut: SwisstopoResult["leftOut"] = {};
  let from = 0;
  const mapped = routes.flatMap((route) => {
    const to = from + route.parts.flat().length;
    const result = mapRoute(route, elevations.slice(from, to), places, at.toISOString());
    from = to;
    if (!result.ok) {
      leftOut[result.reason] = (leftOut[result.reason] ?? 0) + 1;
      return [];
    }
    return [result];
  });
  if (mapped.length === 0) {
    // Lines and elevation model no longer fit together: every tour would be deleted.
    throw new Error("No route could be mapped; nothing was changed.");
  }
  return replaceTours(db, "swisstopo", mapped, at, (tours) => ({
    importedAt: at.toISOString(),
    routes: routes.length,
    leftOut,
    tours,
  }));
}
