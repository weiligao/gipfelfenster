import "server-only";
import { sql } from "drizzle-orm";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import type { ClosureTour, TrailClosures } from "@/lib/notices/closures";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import type { Db } from "@/server/db/query";
import { trailClosures } from "@/server/db/schema";
import { saveVersion, type VersionMeta } from "@/server/db/versioned";
import { noticeTours } from "@/server/notices/tours";

/** What `meta.closures` holds: the version of `trail_closures` in use. */
export type ClosuresMeta = VersionMeta;

/** The listed tours that use a network with closures. */
export async function closureTours(db: Db): Promise<ClosureTour[]> {
  const activities = TOUR_ACTIVITIES.filter((activity) => ACTIVITY_PROFILES[activity].closuresOn.length > 0);
  const tours = await noticeTours(db, activities);
  return tours.map(({ activity, ...tour }) => ({ ...tour, networks: ACTIVITY_PROFILES[activity].closuresOn }));
}

/** Stores a run's closures as the new live version. */
export async function saveTrailClosures(db: Db, data: TrailClosures, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "closures", table: trailClosures, lastVersion: trailClosures.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(trailClosures).values({ version, data });
    },
  );
}

export async function loadTrailClosures(db: Db, version: number): Promise<TrailClosures | null> {
  const rows = await db
    .select({ data: trailClosures.data })
    .from(trailClosures)
    .where(sql`${trailClosures.version} = ${version}`);
  return rows[0]?.data ?? null;
}
