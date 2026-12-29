import "server-only";
import { sql } from "drizzle-orm";
import type { WildlifeNotices } from "@/lib/notices/wildlife";
import type { Db } from "@/server/db/query";
import { wildlifeZones } from "@/server/db/schema";
import { saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.wildlife` holds: the version of `wildlife_zones` in use. */
export type WildlifeMeta = VersionMeta;

/** Stores a run's zones as the new live version. */
export async function saveWildlifeZones(db: Db, data: WildlifeNotices, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "wildlife", table: wildlifeZones, lastVersion: wildlifeZones.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(wildlifeZones).values({ version, data });
    },
  );
}

export async function loadWildlifeZones(db: Db, version: number): Promise<WildlifeNotices | null> {
  const rows = await db
    .select({ data: wildlifeZones.data })
    .from(wildlifeZones)
    .where(sql`${wildlifeZones.version} = ${version}`);
  return rows[0]?.data ?? null;
}
