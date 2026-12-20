import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { byNewest, daysBefore, REPORT_DAYS, type RecentReports, type StoredReport } from "@/lib/reports/recent";
import { parseOuting } from "@/lib/sources/camptocamp/outing";
import { camptocampActivitiesOf } from "@/lib/sources/camptocamp/route";
import { swissDate } from "@/lib/tour-search";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import { legLinks, legs } from "@/server/db/schema";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { loadRecentReports, reportsMeta, saveRecentReports } from "./store";

/**
 * The reports run (see docs/ARCHITECTURE.md, "Recent reports"), twice a day: the Swiss outings
 * on Camptocamp of the last `REPORT_DAYS` days, of every imported activity, matched to the tours by route
 * and activity, stored under a new version. An outing is fetched once, the first time it is
 * listed; later edits to it aren't read. One that is no longer listed (too old, or deleted) is
 * dropped.
 */

export interface ReportsOptions {
  withDb: WithDb;
  camptocamp: Pick<CamptocampClient, "listOutings" | "getOuting">;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface ReportsResult {
  version: number;
  /** Outings listed, and how many of them were fetched in this run. */
  listed: number;
  fetched: number;
  /** Tours with at least one report. */
  tours: number;
}

export async function runReports({
  withDb,
  camptocamp,
  now = () => new Date(),
  log = () => {},
}: ReportsOptions): Promise<ReportsResult> {
  const at = now();
  const today = swissDate(at);
  const from = daysBefore(today, REPORT_DAYS);
  const previous = await withDb(async (db) => {
    const meta = await reportsMeta(db);
    return meta && (await loadRecentReports(db, meta.version));
  });

  const ids = new Set<number>();
  for (const activity of camptocampActivitiesOf(TOUR_ACTIVITIES)) {
    const listed = await camptocamp.listOutings(activity, from, today);
    log(`${activity}: ${listed.length} outings from ${from} to ${today}`);
    listed.forEach((id) => ids.add(id));
  }

  const reports: Record<number, StoredReport> = {};
  let fetched = 0;
  for (const id of ids) {
    const known = previous?.reports[id];
    if (known) {
      reports[id] = known;
      continue;
    }
    fetched++;
    const report = parseOuting(await camptocamp.getOuting(id));
    if (report === null) {
      log(`outing ${id}: not an outing of the expected shape or an imported activity, left out`);
      continue;
    }
    reports[id] = report;
  }

  const routeIds = [...new Set(Object.values(reports).flatMap((report) => report.routeIds))].map(String);
  const tourRows =
    routeIds.length === 0
      ? []
      : await withDb((db) =>
          db
            .select({ id: legs.id, routeId: legLinks.externalId, activity: legs.activity })
            .from(legLinks)
            .innerJoin(legs, eq(legs.id, legLinks.legId))
            .where(
              and(
                eq(legLinks.source, "camptocamp"),
                eq(legLinks.kind, "route"),
                inArray(legLinks.externalId, routeIds),
              ),
            ),
        );
  const tours: Record<number, number[]> = {};
  for (const tour of tourRows) {
    const matching = Object.values(reports)
      .filter((report) => report.routeIds.includes(Number(tour.routeId)) && report.activities.includes(tour.activity))
      .sort(byNewest);
    if (matching.length > 0) {
      tours[tour.id] = matching.map((report) => report.id);
    }
  }

  const data: RecentReports = { reports, tours };
  const version = await withDb((db) => saveRecentReports(db, data, at));
  return { version, listed: ids.size, fetched, tours: Object.keys(tours).length };
}
