import "server-only";
import { sql } from "drizzle-orm";
import type { FiringNotices } from "@/lib/notices/firing";
import type { Db } from "@/server/db/query";
import { firingNotices } from "@/server/db/schema";
import { saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.firing` holds: the version of `firing_notices` in use. */
export type FiringMeta = VersionMeta;

/** Stores a run's notices as the new live version. */
export async function saveFiringNotices(db: Db, data: FiringNotices, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "firing", table: firingNotices, lastVersion: firingNotices.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(firingNotices).values({ version, data });
    },
  );
}

export async function loadFiringNotices(db: Db, version: number): Promise<FiringNotices | null> {
  const rows = await db
    .select({ data: firingNotices.data })
    .from(firingNotices)
    .where(sql`${firingNotices.version} = ${version}`);
  return rows[0]?.data ?? null;
}
