import "server-only";
import { eq, sql } from "drizzle-orm";
import type { LonLat } from "@/lib/geo";
import type { Walk } from "@/lib/walks/network";
import { chunks } from "@/server/db/batch";
import { setMeta } from "@/server/db/meta";
import { queryRows, type Db } from "@/server/db/query";
import { meta, stopWalks } from "@/server/db/schema";

export const WALKS_KEY = "stop_walks";

/** What `meta.stop_walks` says of the walks stored: a hash of what they were computed from, and when. */
export interface WalksMeta {
  inputs: string;
  computedAt: string;
}

/** The stops a place could use: as many and as far as any rule for its stop looks at. */
const NEAREST = 8;
const WITHIN_M = 3000;

interface StopNear extends LonLat {
  id: string;
}
export interface PlaceWithStops extends LonLat {
  id: number;
  stops: StopNear[];
}

/** Every start and end with timed stops around it, and those stops. */
export function placesWithStops(db: Db): Promise<PlaceWithStops[]> {
  return queryRows<PlaceWithStops>(
    db,
    sql`SELECT n.id, ST_X(n.position) AS lon, ST_Y(n.position) AS lat, near.stops
      FROM nodes n JOIN LATERAL (
        SELECT json_agg(json_build_object('id', s.id, 'lon', ST_X(s.position), 'lat', ST_Y(s.position)) ORDER BY s.id)
          AS stops
        FROM (
          SELECT id, position, ST_Distance(position::geography, n.position::geography) AS distance_m
          FROM (
            -- By degrees, which the index can: some more than needed, as a degree is shorter from west to east.
            SELECT id, position FROM stops WHERE has_timetable
            ORDER BY position <-> n.position LIMIT ${2 * NEAREST}::int
          ) candidate
          ORDER BY distance_m LIMIT ${NEAREST}::int
        ) s
        WHERE s.distance_m <= ${WITHIN_M}::int
      ) near ON near.stops IS NOT NULL
      WHERE n.id IN (SELECT node_id FROM leg_access_points)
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
    await setMeta(tx, WALKS_KEY, { inputs }, now);
  });
}
