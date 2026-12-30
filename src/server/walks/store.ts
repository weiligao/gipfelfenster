import "server-only";
import { eq, sql } from "drizzle-orm";
import type { LonLat } from "@/lib/geo";
import type { Walk } from "@/lib/walks/network";
import { chunks } from "@/server/db/batch";
import { setMeta } from "@/server/db/meta";
import { queryRows, type Db } from "@/server/db/query";
import { meta, stopWalks } from "@/server/db/schema";
import { nearestTimedStops } from "@/server/tours/near-stops";
import { assignStops } from "@/server/tours/store";

export const WALKS_KEY = "stop_walks";

/** What `meta.stop_walks` says of the walks stored: a hash of what they were computed from, and when. */
export interface WalksMeta {
  inputs: string;
  computedAt: string;
}

/** Farther ones are never within any limit for a stop (src/lib/tours/imported.ts). */
const WITHIN_M = 3000;

interface StopNear extends LonLat {
  id: string;
}
export interface PlaceWithStops extends LonLat {
  id: number;
  stops: StopNear[];
}

/**
 * Every start and end with timed stops around it, and those stops. Also a start its tour lost for want of a stop: the
 * next import decides by its walks.
 */
export function placesWithStops(db: Db): Promise<PlaceWithStops[]> {
  return queryRows<PlaceWithStops>(
    db,
    sql`SELECT n.id, ST_X(n.position) AS lon, ST_Y(n.position) AS lat, near.stops
      FROM nodes n JOIN LATERAL (
        SELECT json_agg(json_build_object('id', s.id, 'lon', ST_X(s.position), 'lat', ST_Y(s.position)) ORDER BY s.id)
          AS stops
        FROM (${nearestTimedStops(sql`n`)}) s
        WHERE s.distance <= ${WITHIN_M}::int
      ) near ON near.stops IS NOT NULL
      WHERE n.kind = 'access-point' OR n.id IN (SELECT node_id FROM leg_access_points)
      ORDER BY n.id`,
  );
}

/** What the stored walks were computed from. */
export async function storedInputs(db: Db): Promise<string | null> {
  const [row] = await db.select({ value: meta.value }).from(meta).where(eq(meta.key, WALKS_KEY));
  return (row?.value as { inputs: string } | undefined)?.inputs ?? null;
}

export interface StopWalk extends Walk {
  nodeId: number;
  stopId: string;
}

/** Replaces the walks, and with them the stop of every place. */
export async function replaceWalks(db: Db, walks: readonly StopWalk[], inputs: string, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(stopWalks);
    for (const chunk of chunks(walks)) {
      await tx.insert(stopWalks).values(
        chunk.map((walk) => ({
          ...walk,
          distanceM: Math.round(walk.distanceM),
          ascentM: Math.round(walk.ascentM),
          descentM: Math.round(walk.descentM),
          minutes: Math.round(walk.minutes),
        })),
      );
    }
    await assignStops(tx);
    await setMeta(tx, WALKS_KEY, { inputs }, now);
  });
}
