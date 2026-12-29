import "server-only";
import { ACTIVITY_PROFILES, isOnSnow } from "@/lib/activities";
import { matchWildlife, type WildlifeZone } from "@/lib/notices/wildlife";
import { parseZones } from "@/lib/sources/bafu-zones/zones";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import { noticeTours } from "@/server/notices/tours";
import { saveWildlifeZones } from "./store";

/**
 * The wildlife zones run (see docs/ARCHITECTURE.md, "Wildlife zones"), weekly: the cantons' rest zones and the federal
 * game reserves, and the tours on snow that lead through them, stored under a new version.
 */

/** The types of tours the zones are looked for on. */
export const ON_SNOW: readonly TourActivity[] = TOUR_ACTIVITIES.filter((activity) =>
  isOnSnow(ACTIVITY_PROFILES[activity]),
);

export interface WildlifeOptions {
  withDb: WithDb;
  /** A layer's features, as the API returns them. */
  fetchZones: (kind: WildlifeZone["kind"]) => Promise<unknown[]>;
  now?: () => Date;
}

export interface WildlifeResult {
  version: number;
  /** Zones used, by kind, the rest zones left out for their canton's terms, and the zones on a tour. */
  restZones: number;
  leftOut: number;
  reserves: number;
  used: number;
  /** Zones whose season the source only describes: they always count. */
  inWords: number;
  /** Tours looked at and those through a zone, by type. */
  tours: { activity: TourActivity; total: number; matched: number }[];
}

export async function runWildlife({
  withDb,
  fetchZones,
  now = () => new Date(),
}: WildlifeOptions): Promise<WildlifeResult> {
  const restZones = parseZones(await fetchZones("rest-zone"), "rest-zone");
  const reserves = parseZones(await fetchZones("reserve"), "reserve");
  const zones = { ...restZones.zones, ...reserves.zones };
  const at = now();
  const tours = await withDb((db) => noticeTours(db, ON_SNOW));
  const data = matchWildlife(tours, zones);
  const version = await withDb((db) => saveWildlifeZones(db, data, at));
  return {
    version,
    restZones: Object.keys(restZones.zones).length,
    leftOut: restZones.leftOut,
    reserves: Object.keys(reserves.zones).length,
    used: Object.keys(data.zones).length,
    inWords: Object.values(zones).filter(({ period }) => period === null).length,
    tours: ON_SNOW.map((activity) => {
      const own = tours.filter((tour) => tour.activity === activity);
      return { activity, total: own.length, matched: own.filter(({ id }) => data.tours[String(id)]).length };
    }),
  };
}
