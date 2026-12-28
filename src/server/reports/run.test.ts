import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route1190193 from "@/lib/sources/camptocamp/fixtures/route-1190193.json";
import outing1864292 from "@/lib/sources/camptocamp/fixtures/outing-1864292.json";
import outing1725686 from "@/lib/sources/camptocamp/fixtures/outing-1725686.json";
import type { RecentReports } from "@/lib/reports/recent";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import { runReports } from "./run";
import { loadRecentReports, loadTourReports, reportsMeta, saveRecentReports } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
let tours: { id: number; activity: string }[];

/** 18:00 in Zurich on December 16, 2026. */
const T1 = new Date("2026-12-16T17:00:00Z");

// The fixtures' outings, moved into the window: a ski outing two days ago and one five days ago.
const SKI = { ...outing1864292, date_end: "2026-12-14" };
const OLDER = { ...outing1725686, date_end: "2026-12-11" };
const HIKE = { ...outing1864292, document_id: 3, activities: ["hiking"] };

/** `outings`: those of the last days by activity; `last`: a route's listing. */
function fakeCamptocamp(
  outings: Record<string, unknown[]>,
  last: unknown[] = [],
): Pick<CamptocampClient, "listOutings" | "listRouteOutings" | "getOuting"> {
  const all = Object.values(outings).flat() as { document_id: number }[];
  return {
    listOutings: vi.fn(async (activity: string) =>
      (outings[activity] ?? []).map((outing) => (outing as { document_id: number }).document_id),
    ),
    listRouteOutings: vi.fn(async () => last),
    getOuting: vi.fn(async (id: number) => all.find((outing) => outing.document_id === id) ?? null),
  };
}

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  // A route for both activities near Lauenen: one ski tour and one snowshoe tour.
  await replaceStops(db, [{ id: "8501004", name: "Lauenen", lon: 7.3224, lat: 46.44 }], T1);
  await writeDayTours(db, [mapRoute(route1190193, NO_NAMES, T1.toISOString())], T1);
  tours = await db.select({ id: schema.legs.id, activity: schema.legs.activity }).from(schema.legs);
}, 60_000);

function tourId(activity: string): number {
  const tour = tours.find((candidate) => candidate.activity === activity);
  if (!tour) {
    throw new Error(`no ${activity} tour`);
  }
  return tour.id;
}

afterAll(async () => {
  await client.close();
});

describe("runReports", () => {
  it("lists the last 14 days, and gives each tour the reports of its route and activity", async () => {
    const camptocamp = fakeCamptocamp({ skitouring: [SKI, OLDER, HIKE] });
    const result = await runReports({ withDb, camptocamp, now: () => T1 });
    expect(result).toMatchObject({ listed: 3, fetched: 3, tours: 1 });
    expect(camptocamp.listOutings).toHaveBeenCalledWith("skitouring", "2026-12-02", "2026-12-16");
    expect(camptocamp.listOutings).toHaveBeenCalledWith("snowshoeing", "2026-12-02", "2026-12-16");
    expect(camptocamp.listOutings).toHaveBeenCalledWith("mountain_climbing", "2026-12-02", "2026-12-16");
    expect(camptocamp.listOutings).toHaveBeenCalledTimes(9);

    expect(await reportsMeta(db)).toEqual({ version: result.version, computedAt: T1.toISOString() });
    const data = await loadRecentReports(db, result.version);
    // Newest first. The snowshoe tour of the same route has none, and the hike belongs to no tour:
    // the route has no hiking tour.
    expect(data?.tours).toEqual({ [tourId("skitouring")]: [1864292, 1725686], [tourId("snowshoeing")]: [] });
    expect(Object.keys(data?.reports ?? {})).toEqual(["3", "1725686", "1864292"]);
    expect(data?.reports[1864292]).toMatchObject({ date: "2026-12-14", rating: "good", snowFromM: 1530 });
  });

  it("fetches only outings it doesn't know yet, and drops those no longer listed", async () => {
    const NEW = { ...outing1864292, document_id: 4, date_end: "2026-12-16", activities: ["snowshoeing"] };
    const camptocamp = fakeCamptocamp({ skitouring: [SKI], snowshoeing: [NEW] });
    const result = await runReports({ withDb, camptocamp, now: () => T1 });
    expect(camptocamp.getOuting).toHaveBeenCalledTimes(1);
    expect(camptocamp.getOuting).toHaveBeenCalledWith(4);

    const data = await loadRecentReports(db, result.version);
    expect(data?.tours).toEqual({ [tourId("skitouring")]: [1864292], [tourId("snowshoeing")]: [4] });
    expect(Object.keys(data?.reports ?? {})).toEqual(["4", "1864292"]);
  });

  const LISTED = { document_id: 9, activities: ["snowshoeing"], date_end: "2019-03-02", condition_rating: "good" };
  /** As before the first run. */
  const start = async () => {
    await db.delete(schema.meta).where(eq(schema.meta.key, "reports"));
    await db.delete(schema.recentReports);
    await db.delete(schema.routeReports);
  };

  it("asks once for all of a route's reports, and shows none where there is none", async () => {
    await start();
    const older = { ...LISTED, document_id: 8, date_end: "2015-01-01" };
    const camptocamp = fakeCamptocamp({}, [LISTED, older, { document_id: 7 }]);
    const result = await runReports({ withDb, camptocamp, now: () => T1 });
    expect(result).toMatchObject({ asked: 1, toAsk: 0, tours: 1 });
    const data = await loadRecentReports(db, result.version);
    expect(data?.tours).toEqual({ [tourId("skitouring")]: [], [tourId("snowshoeing")]: [9, 8] });
    expect(Object.keys(data?.reports ?? {})).toEqual(["8", "9"]);

    const again = fakeCamptocamp({});
    const next = await runReports({ withDb, camptocamp: again, now: () => T1 });
    expect(again.listRouteOutings).not.toHaveBeenCalled();
    expect((await loadRecentReports(db, next.version))?.tours).toEqual(data?.tours);
  });

  it("leaves a tour out until its route was asked for", async () => {
    await start();
    const result = await runReports({ withDb, camptocamp: fakeCamptocamp({}, [LISTED]), maxRoutes: 0, now: () => T1 });
    expect(result).toMatchObject({ asked: 0, toAsk: 1, tours: 0 });
    expect(await loadRecentReports(db, result.version)).toMatchObject({ reports: {}, tours: {}, complete: [] });
  });

  it("keeps the last ones once it is older than 14 days", async () => {
    await start();
    await runReports({ withDb, camptocamp: fakeCamptocamp({ skitouring: [SKI, OLDER] }), now: () => T1 });
    const later = new Date("2027-02-16T17:00:00Z");
    const result = await runReports({ withDb, camptocamp: fakeCamptocamp({}), now: () => later });
    const data = await loadRecentReports(db, result.version);
    expect(data?.tours[tourId("skitouring")]).toEqual([1864292, 1725686]);
    expect(data?.reports[1864292]?.snowFromM).toBe(1530);
  });

  it("fills up the recent reports with older ones to three, each once", async () => {
    await start();
    const old = (id: number, year: number) => ({
      ...LISTED,
      document_id: id,
      activities: ["skitouring"],
      date_end: `${year}-03-02`,
    });
    const camptocamp = fakeCamptocamp({ skitouring: [SKI] }, [SKI, old(12, 2024), old(11, 2023), old(10, 2022)]);
    const result = await runReports({ withDb, camptocamp, now: () => T1 });
    const data = await loadRecentReports(db, result.version);
    expect(data?.tours[tourId("skitouring")]).toEqual([1864292, 12, 11]);
    // The listing doesn't replace the fetched one, which has the snow line.
    expect(data?.reports[1864292]?.snowFromM).toBe(1530);
    expect(Object.keys(data?.reports ?? {})).toEqual(["11", "12", "1864292"]);
  });

  it("asks every route of what was stored before all reports were kept, and shows the last ones until then", async () => {
    await start();
    const known = { id: 9, url: "", date: "2019-03-02", rating: "good" as const, snowFromM: null };
    await saveRecentReports(
      db,
      {
        reports: { 9: { ...known, routeIds: [1190193], activities: ["snowshoeing"] } },
        tours: { [tourId("skitouring")]: [], [tourId("snowshoeing")]: [9] },
      },
      T1,
    );
    const waiting = await runReports({ withDb, camptocamp: fakeCamptocamp({}), maxRoutes: 0, now: () => T1 });
    expect(waiting).toMatchObject({ asked: 0, toAsk: 1 });
    expect((await loadRecentReports(db, waiting.version))?.tours).toEqual({
      [tourId("skitouring")]: [],
      [tourId("snowshoeing")]: [9],
    });
    const older = { ...LISTED, document_id: 8, date_end: "2015-01-01" };
    const asked = await runReports({ withDb, camptocamp: fakeCamptocamp({}, [LISTED, older]), now: () => T1 });
    expect((await loadRecentReports(db, asked.version))?.tours[tourId("snowshoeing")]).toEqual([9, 8]);
  });

  it("fetches a recent report again that was stored without its difficulty", async () => {
    await start();
    const first = await runReports({ withDb, camptocamp: fakeCamptocamp({ skitouring: [SKI] }), now: () => T1 });
    const stored = await loadRecentReports(db, first.version);
    const { grades: _, ...report } = stored?.reports[1864292] ?? {};
    await db
      .update(schema.recentReports)
      .set({ data: { reports: { 1864292: report }, tours: {} } as unknown as RecentReports })
      .where(eq(schema.recentReports.version, first.version));
    const camptocamp = fakeCamptocamp({ skitouring: [SKI] });
    const next = await runReports({ withDb, camptocamp, now: () => T1 });
    expect(camptocamp.getOuting).toHaveBeenCalledOnce();
    expect((await loadRecentReports(db, next.version))?.reports[1864292]?.grades).toEqual({ skitouring: "L" });
  });

  it("keeps all reports of a route, adds new ones and drops a deleted one", async () => {
    await start();
    const old = [2024, 2023, 2022, 2021].map((year) => ({
      ...LISTED,
      document_id: year,
      activities: ["skitouring"],
      date_end: `${year}-03-02`,
      labande_global_rating: "PD",
    }));
    const all = async () =>
      (await loadTourReports(db, tourId("skitouring"), "2026-12-16")).map(({ id, grade }) => [id, grade]);
    const rest = old.map(({ document_id: id }) => [id, "WS"]);
    const first = await runReports({
      withDb,
      camptocamp: fakeCamptocamp({ skitouring: [SKI] }, [SKI, ...old]),
      now: () => T1,
    });
    expect(await all()).toEqual([[1864292, "L"], ...rest]);
    // The lists have the last three, and how many there are.
    const data = await loadRecentReports(db, first.version);
    expect(data?.tours[tourId("skitouring")]).toEqual([1864292, 2024, 2023]);
    expect(data?.totals).toEqual({ [tourId("skitouring")]: 5, [tourId("snowshoeing")]: 0 });
    expect(await loadTourReports(db, tourId("snowshoeing"), "2026-12-16")).toEqual([]);

    // One is deleted, and one is new: without asking for the route again.
    const camptocamp = fakeCamptocamp({ skitouring: [OLDER] });
    const next = await runReports({ withDb, camptocamp, now: () => T1 });
    expect(camptocamp.listRouteOutings).not.toHaveBeenCalled();
    expect(await all()).toEqual([[1725686, "L"], ...rest]);
    expect((await loadRecentReports(db, next.version))?.tours[tourId("skitouring")]).toEqual([1725686, 2024, 2023]);
  });
});
