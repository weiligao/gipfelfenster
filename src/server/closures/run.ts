import "server-only";
import { matchClosures, type ClosedTrail, type TrailNetwork } from "@/lib/notices/closures";
import { CLOSURE_LAYERS, parseClosures } from "@/lib/sources/astra-closures/closures";
import type { WithDb } from "@/server/db/client";
import type { ClosureClient } from "@/server/sources/astra-closures/client";
import { closureTours, saveTrailClosures } from "./store";

/**
 * The closures run (see docs/ARCHITECTURE.md, "Trail closures"), daily: ASTRA's closed trails and the tours that run
 * along them, stored under a new version.
 */

export interface ClosuresOptions {
  withDb: WithDb;
  client: ClosureClient;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface ClosuresResult {
  version: number;
  /** Closed stretches the source has, and those on a tour. */
  closures: number;
  used: number;
  /** Tours looked at, those with a closure, and those without a line. */
  tours: number;
  matched: number;
  withoutLine: number;
}

export async function runClosures({
  withDb,
  client,
  now = () => new Date(),
  log = () => {},
}: ClosuresOptions): Promise<ClosuresResult> {
  const trails: ClosedTrail[] = [];
  for (const network of Object.keys(CLOSURE_LAYERS) as TrailNetwork[]) {
    const closed = parseClosures(await client.features(network), network);
    if (closed.length === 0) {
      // There are always some: the API answers an unknown or emptied layer without an error.
      throw new Error(`No closures on ${CLOSURE_LAYERS[network]}`);
    }
    log(`${network}: ${closed.length} closed stretches`);
    trails.push(...closed);
  }
  const at = now();
  const tours = await withDb(closureTours);
  const data = matchClosures(tours, trails);
  const version = await withDb((db) => saveTrailClosures(db, data, at));
  return {
    version,
    closures: trails.length,
    used: Object.keys(data.closures).length,
    tours: tours.length,
    matched: Object.keys(data.tours).length,
    withoutLine: tours.filter(({ line }) => line === null).length,
  };
}
