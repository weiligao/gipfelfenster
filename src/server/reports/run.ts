import "server-only";
import { and, eq } from "drizzle-orm";
import {
  byNewest,
  daysBefore,
  MAX_REPORTS,
  REPORT_DAYS,
  type RecentReports,
  type RouteReport,
  type StoredReport,
} from "@/lib/reports/recent";
import { outingUrl, parseOuting, parseRouteOutings } from "@/lib/sources/camptocamp/outing";
import { camptocampActivitiesOf } from "@/lib/sources/camptocamp/route";
import { swissDate } from "@/lib/tour-search";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import type { WithDb } from "@/server/db/client";
import { legLinks, legs } from "@/server/db/schema";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import {
  lastRouteReports,
  loadRecentReports,
  loadRouteReports,
  reportsMeta,
  saveRecentReports,
  saveRouteReports,
  type RouteReports,
} from "./store";

/**
 * The reports run (see docs/ARCHITECTURE.md, "Recent reports"), twice a day: the Swiss outings
 * on Camptocamp of the last `REPORT_DAYS` days, of every imported activity, and once all those of each route with a
 * tour. Every report goes to its route in `route_reports`; the recent ones and each tour's last `MAX_REPORTS`
 * are stored together under a new version, for the lists. A recent outing is fetched once,
 * the first time it is listed; later edits to it aren't read. One that is no longer listed was
 * deleted and is dropped.
 */

/** The most routes asked for all their reports in one run: about an hour at one request a second. */
const ROUTES_PER_RUN = 3000;

export interface ReportsOptions {
  withDb: WithDb;
  camptocamp: Pick<CamptocampClient, "listOutings" | "listRouteOutings" | "getOuting">;
  /** The most routes asked for all their reports. */
  maxRoutes?: number;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface ReportsResult {
  version: number;
  /** Outings listed, and how many of them were fetched in this run. */
  listed: number;
  fetched: number;
  /** Routes asked for all their reports in this run, and those still to ask. */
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
    // One stored before January 2027 lacks its difficulty.
    if (known?.grades) {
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

  const complete = new Set(previous?.complete);
  const toAsk = [...new Set(tours.map(({ routeId }) => routeId))].filter((routeId) => !complete.has(routeId));
  const asking = toAsk.slice(0, maxRoutes);
  log(`${asking.length} of ${toAsk.length} routes asked for all their reports`);
  const routes = new RouteLists();
  for (const routeId of asking) {
    for (const report of parseRouteOutings(await camptocamp.listRouteOutings(routeId), routeId)) {
      if (report.date <= today) {
        routes.add(report);
      }
    }
  }

  // The routes already complete change by the recent reports only.
  const deleted = (previous?.recent ?? [])
    .filter((id) => !ids.has(id))
    .flatMap((id) => previous?.reports[id] ?? [])
    .filter(({ date }) => date >= from);
  const recent = Object.values(reports);
  const changed = new Set([...recent, ...deleted].flatMap(({ routeIds }) => routeIds).filter((id) => complete.has(id)));
  if (changed.size > 0) {
    routes.load(await withDb((db) => loadRouteReports(db, [...changed].map(String))));
  }
  asking.forEach((routeId) => complete.add(routeId));
  deleted.forEach((report) => routes.remove(report));
  // They replace those of a listing, which have no snow line.
  recent.forEach((report) => routes.add(report, complete));
  const last = await withDb(async (db) => {
    await saveRouteReports(db, routes.rows(), at);
    return new Map((await lastRouteReports(db)).map((row) => [`${row.externalId}|${row.activity}`, row]));
  });

  const data: RecentReports = {
    reports,
    tours: {},
    totals: {},
    complete: [...complete],
    recent: Object.keys(reports).map(Number),
  };
  const recentByRoute = byRoute(reports);
  for (const { id, routeId, activity } of tours) {
    if (complete.has(routeId)) {
      const row = last.get(`${routeId}|${activity}`);
      data.tours[id] = (row?.reports ?? []).map((report) => report.id);
      row?.reports.forEach((report) => keep(data, report, routeId, activity));
      if (row && row.total > MAX_REPORTS) {
        (data.totals ??= {})[id] = row.total;
      }
      continue;
    }
    // Until its route is asked: the recent ones and those known before.
    const known = previous?.tours[id];
    const older = (known ?? []).flatMap((report) => previous?.reports[report] ?? []).filter(({ date }) => date < from);
    const shown = [
      ...(recentByRoute.get(routeId) ?? []).filter(({ activities }) => activities.includes(activity)).sort(byNewest),
      ...older,
    ].slice(0, MAX_REPORTS);
    if (known || shown.length > 0) {
      shown.forEach((report) => (data.reports[report.id] ??= report));
      data.tours[id] = shown.map((report) => report.id);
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

/** The reports of the routes that change in a run, by route and tour type. */
class RouteLists {
  private readonly lists = new Map<
    string,
    { externalId: string; activity: TourActivity; byId: Map<number, RouteReport> }
  >();

  private list(externalId: string, activity: TourActivity) {
    const key = `${externalId}|${activity}`;
    const list = this.lists.get(key) ?? { externalId, activity, byId: new Map<number, RouteReport>() };
    this.lists.set(key, list);
    return list.byId;
  }

  load(rows: readonly RouteReports[]) {
    for (const { externalId, activity, reports } of rows) {
      reports.forEach((report) => this.list(externalId, activity).set(report.id, report));
    }
  }

  /** Adds a report to its routes, or only to those `among` them. */
  add({ id, date, rating, snowFromM, routeIds, activities, grades }: StoredReport, among?: ReadonlySet<number>) {
    for (const routeId of routeIds.filter((route) => among?.has(route) ?? true)) {
      for (const activity of activities) {
        this.list(String(routeId), activity).set(id, {
          id,
          date,
          grade: grades?.[activity] ?? null,
          rating,
          snowFromM,
        });
      }
    }
  }

  remove({ id }: StoredReport) {
    this.lists.forEach(({ byId }) => byId.delete(id));
  }

  rows(): RouteReports[] {
    return [...this.lists.values()].map(({ externalId, activity, byId }) => ({
      externalId,
      activity,
      reports: [...byId.values()].sort(byNewest),
    }));
  }
}

/** Adds one of a route's last reports to those of the lists; a report can be of two routes or tour types. */
function keep(data: RecentReports, { grade, ...report }: RouteReport, routeId: number, activity: TourActivity) {
  const known = data.reports[report.id];
  data.reports[report.id] = {
    ...report,
    url: outingUrl(report.id),
    routeIds: [...new Set([...(known?.routeIds ?? []), routeId])],
    activities: [...new Set([...(known?.activities ?? []), activity])],
    grades: { ...known?.grades, ...(grade !== null && { [activity]: grade }) },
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
