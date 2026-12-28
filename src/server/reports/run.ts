import "server-only";
import { and, eq } from "drizzle-orm";
import {
  byNewest,
  daysBefore,
  MAX_REPORTS,
  REPORT_DAYS,
  type RecentReports,
  type StoredReport,
} from "@/lib/reports/recent";
import { parseOuting, parseRouteOutings } from "@/lib/sources/camptocamp/outing";
import { camptocampActivitiesOf } from "@/lib/sources/camptocamp/route";
import { swissDate } from "@/lib/tour-search";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import { legLinks, legs } from "@/server/db/schema";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { loadRecentReports, reportsMeta, saveRecentReports } from "./store";

/**
 * The reports run (see docs/ARCHITECTURE.md, "Recent reports"), twice a day: the Swiss outings
 * on Camptocamp of the last `REPORT_DAYS` days, of every imported activity, and for a tour with fewer than
 * `MAX_REPORTS` of them its last ones, matched by route and activity and stored under a new version. An outing is fetched once,
 * the first time it is listed; later edits to it aren't read. A recent one that is no longer listed was
 * deleted and is dropped; an older one is kept until enough newer ones follow.
 */

/** The most routes asked for their last reports in one run: about an hour at one request a second. */
const ROUTES_PER_RUN = 3000;

export interface ReportsOptions {
  withDb: WithDb;
  camptocamp: Pick<CamptocampClient, "listOutings" | "listRouteOutings" | "getOuting">;
  /** The most routes asked for their last reports. */
  maxRoutes?: number;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface ReportsResult {
  version: number;
  /** Outings listed, and how many of them were fetched in this run. */
  listed: number;
  fetched: number;
  /** Routes asked for their last reports in this run, and those still to ask. */
  asked: number;
  toAsk: number;
  /** Tours with at least one report. */
  tours: number;
}

export async function runReports({
  withDb,
  camptocamp,
  maxRoutes = ROUTES_PER_RUN,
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

  const tours = await withDb((db) =>
    db
      .select({ id: legs.id, routeId: legLinks.externalId, activity: legs.activity })
      .from(legLinks)
      .innerJoin(legs, eq(legs.id, legLinks.legId))
      .where(and(eq(legLinks.source, "camptocamp"), eq(legLinks.kind, "route")))
      .orderBy(legs.id),
  ).then((rows) => rows.map((tour) => ({ ...tour, routeId: Number(tour.routeId) })));

  const asked = new Set(previous?.listed);
  const older: Record<number, StoredReport> = {};
  for (const report of Object.values(previous?.reports ?? {})) {
    if (report.date < from) {
      older[report.id] = report;
    } else if (!ids.has(report.id)) {
      // Deleted: the one before it is among the routes' last again.
      report.routeIds.forEach((routeId) => asked.delete(routeId));
    }
  }

  const recentByRoute = byRoute(reports);
  const matches = (tour: { routeId: number; activity: TourActivity }, routes: Map<number, StoredReport[]>) =>
    (routes.get(tour.routeId) ?? []).filter((report) => report.activities.includes(tour.activity)).sort(byNewest);
  const toAsk = [
    ...new Set(
      tours
        .filter((tour) => !asked.has(tour.routeId) && matches(tour, recentByRoute).length < MAX_REPORTS)
        .map((tour) => tour.routeId),
    ),
  ];
  const asking = toAsk.slice(0, maxRoutes);
  log(`${asking.length} of ${toAsk.length} routes asked for their last reports`);
  for (const routeId of asking) {
    for (const report of parseRouteOutings(await camptocamp.listRouteOutings(routeId), routeId)) {
      // The listing repeats the recent ones, without their snow line.
      if (report.date <= today && !reports[report.id]) {
        const known = older[report.id];
        older[report.id] = known ? { ...known, routeIds: [...new Set([...known.routeIds, routeId])] } : report;
      }
    }
    asked.add(routeId);
  }

  const olderByRoute = byRoute(older);
  const data: RecentReports = { reports, tours: {}, listed: [...asked] };
  for (const tour of tours) {
    const last = [...matches(tour, recentByRoute), ...matches(tour, olderByRoute)].slice(0, MAX_REPORTS);
    last.forEach((report) => (data.reports[report.id] = report));
    if (last.length > 0 || asked.has(tour.routeId)) {
      data.tours[tour.id] = last.map((report) => report.id);
    }
  }

  const version = await withDb((db) => saveRecentReports(db, data, at));
  return {
    version,
    listed: ids.size,
    fetched,
    asked: asking.length,
    toAsk: toAsk.length - asking.length,
    tours: Object.values(data.tours).filter((found) => found.length > 0).length,
  };
}

function byRoute(reports: Record<number, StoredReport>): Map<number, StoredReport[]> {
  const routes = new Map<number, StoredReport[]>();
  for (const report of Object.values(reports)) {
    for (const routeId of report.routeIds) {
      routes.set(routeId, [...(routes.get(routeId) ?? []), report]);
    }
  }
  return routes;
}
