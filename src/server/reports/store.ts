import "server-only";
import { sql } from "drizzle-orm";
import type { RecentReports } from "@/lib/reports/recent";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { meta, recentReports } from "@/server/db/schema";

/** What `meta.reports` holds: the version of `recent_reports` in use. */
export interface ReportsMeta {
  version: number;
  computedAt: string;
}

export async function reportsMeta(db: Db): Promise<ReportsMeta | null> {
  const rows = await db
    .select({ value: meta.value })
    .from(meta)
    .where(sql`${meta.key} = 'reports'`);
  return (rows[0]?.value as ReportsMeta | undefined) ?? null;
}

/**
 * Stores a run's reports under a new version and switches to it in one transaction, then
 * removes the versions before the previous one, as `saveAvalancheDays` (src/server/avalanche/store.ts) does.
 */
export async function saveRecentReports(db: Db, data: RecentReports, now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const version = ((await reportsMeta(tx))?.version ?? 0) + 1;
    await tx.insert(recentReports).values({ version, data });
    const value: ReportsMeta = { version, computedAt: now.toISOString() };
    await setMeta(tx, "reports", value, now);
    await tx.delete(recentReports).where(sql`${recentReports.version} < ${version - 1}`);
    return version;
  });
}

export async function loadRecentReports(db: Db, version: number): Promise<RecentReports | null> {
  const rows = await db
    .select({ data: recentReports.data })
    .from(recentReports)
    .where(sql`${recentReports.version} = ${version}`);
  return rows[0]?.data ?? null;
}
