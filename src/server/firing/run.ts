import "server-only";
import { matchFiring } from "@/lib/notices/firing";
import { parseFiringZones } from "@/lib/sources/vbs-firing/zones";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import { noticeTours } from "@/server/notices/tours";
import { saveFiringNotices } from "./store";

/**
 * The firing notices run (see docs/ARCHITECTURE.md, "Firing notices"), daily: the danger zones of the army's ranges with
 * their days with firing, and the tours that lead through them, stored under a new version.
 */

export interface FiringOptions {
  withDb: WithDb;
  /** Every danger zone, as the API returns them. */
  fetchZones: () => Promise<unknown[]>;
  now?: () => Date;
}

export interface FiringResult {
  version: number;
  /** The last day the notices cover. */
  until: string;
  /** Danger zones the source has, those with firing on some day, and those on a tour. */
  zones: number;
  active: number;
  used: number;
  /** Tours looked at, those through a zone, and those through one with firing on some day. */
  tours: number;
  matched: number;
  affected: number;
}

export async function runFiring({ withDb, fetchZones, now = () => new Date() }: FiringOptions): Promise<FiringResult> {
  const source = parseFiringZones(await fetchZones());
  const at = now();
  const tours = await withDb((db) => noticeTours(db, TOUR_ACTIVITIES));
  const data = matchFiring(tours, source);
  const version = await withDb((db) => saveFiringNotices(db, data, at));
  const isActive = (key: string) => Object.keys(source.zones[key]?.days ?? {}).length > 0;
  const matched = Object.values(data.tours);
  return {
    version,
    until: data.until,
    zones: Object.keys(source.zones).length,
    active: Object.keys(source.zones).filter(isActive).length,
    used: Object.keys(data.zones).length,
    tours: tours.length,
    matched: matched.length,
    affected: matched.filter((zones) => zones.some(({ key }) => isActive(key))).length,
  };
}
