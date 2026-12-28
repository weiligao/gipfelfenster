import "server-only";
import { inArray, sql } from "drizzle-orm";
import { byNewest, MAX_REPORTS, type RecentReports, type RouteReport, type ShownReport } from "@/lib/reports/recent";
import { outingUrl } from "@/lib/sources/camptocamp/outing";
import type { TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { recentReports, routeReports } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.reports` holds: the version of `recent_reports` in use. */
export type ReportsMeta = VersionMeta;

export function reportsMeta(db: Db): Promise<ReportsMeta | null> {
  return readVersion(db, "reports");
}

/** Stores a run's reports as the new live version. */
export async function saveRecentReports(db: Db, data: RecentReports, now: Date): Promise<number> {
  // Until 1.27.0 is live: 1.26.0 reads these too, and shows "Schnee ab NaN m" without the field (docs/ROADMAP.md).
  const reports = Object.fromEntries(
    Object.entries(data.reports).map(([id, report]) => [id, { ...report, snowFromM: null }]),
  );
  return saveVersion(
    db,
    { key: "reports", table: recentReports, lastVersion: recentReports.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(recentReports).values({ version, data: { ...data, reports } });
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

/** A route's reports for one tour type, newest first. */
export interface RouteReports {
  externalId: string;
  activity: TourActivity;
  reports: RouteReport[];
}

/** Rows per statement. */
const CHUNK = 500;

export async function loadRouteReports(db: Db, externalIds: readonly string[]): Promise<RouteReports[]> {
  const { externalId, activity, reports } = routeReports;
  return db
    .select({ externalId, activity, reports })
    .from(routeReports)
    .where(inArray(externalId, [...externalIds]));
}

export async function saveRouteReports(db: Db, rows: readonly RouteReports[], now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += CHUNK) {
      await tx
        .insert(routeReports)
        .values(rows.slice(i, i + CHUNK).map((row) => ({ ...row, updatedAt: now })))
        .onConflictDoUpdate({
          target: [routeReports.externalId, routeReports.activity],
          set: { reports: sql`excluded.reports`, updatedAt: sql`excluded.updated_at` },
        });
    }
  });
}

/** The last `MAX_REPORTS` reports of every route and tour type, and how many there are. */
export async function lastRouteReports(db: Db): Promise<(RouteReports & { total: number })[]> {
  return queryRows(
    db,
    sql`SELECT external_id AS "externalId", activity, jsonb_array_length(reports) AS total,
          jsonb_path_query_array(reports, ${`$[0 to ${MAX_REPORTS - 1}]`}::jsonpath) AS reports
        FROM route_reports`,
  );
}

/** Every report of a tour's Camptocamp routes, its own and those of the entries listed under it, newest first. */
export async function loadTourReports(db: Db, tourId: number): Promise<ShownReport[]> {
  const rows = await queryRows<{ reports: RouteReport[] }>(
    db,
    sql`SELECT rr.reports
        FROM legs l
        JOIN leg_links ll ON ll.leg_id = l.id AND ll.source = 'camptocamp' AND ll.kind = 'route'
        JOIN route_reports rr ON rr.external_id = ll.external_id AND rr.activity = l.activity
        WHERE l.id = ${tourId} OR l.same_as = ${tourId}`,
  );
  const byId = new Map(rows.flatMap(({ reports }) => reports).map((report) => [report.id, report]));
  return [...byId.values()].map((report) => ({ ...report, url: outingUrl(report.id) })).sort(byNewest);
}
