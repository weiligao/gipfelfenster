import "server-only";
import { sql } from "drizzle-orm";
import type { RecentReports } from "@/lib/reports/recent";
import type { Db } from "@/server/db/query";
import { recentReports } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.reports` holds: the version of `recent_reports` in use. */
export type ReportsMeta = VersionMeta;

export function reportsMeta(db: Db): Promise<ReportsMeta | null> {
  return readVersion(db, "reports");
}

/** Stores a run's reports as the new live version. */
export async function saveRecentReports(db: Db, data: RecentReports, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "reports", table: recentReports, lastVersion: recentReports.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(recentReports).values({ version, data });
    },
  );
}

export async function loadRecentReports(db: Db, version: number): Promise<RecentReports | null> {
  const rows = await db
    .select({ data: recentReports.data })
    .from(recentReports)
    .where(sql`${recentReports.version} = ${version}`);
  return rows[0]?.data ?? null;
}
