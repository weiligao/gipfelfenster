import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route1190193 from "@/lib/sources/camptocamp/fixtures/route-1190193.json";
import outing1864292 from "@/lib/sources/camptocamp/fixtures/outing-1864292.json";
import outing1725686 from "@/lib/sources/camptocamp/fixtures/outing-1725686.json";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import type { CamptocampClient } from "@/server/sources/camptocamp/client";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import { runReports } from "./run";
import { loadRecentReports, reportsMeta } from "./store";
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

function fakeCamptocamp(outings: Record<string, unknown[]>): Pick<CamptocampClient, "listOutings" | "getOuting"> {
  const all = Object.values(outings).flat() as { document_id: number }[];
  return {
    listOutings: vi.fn(async (activity: string) =>
      (outings[activity] ?? []).map((outing) => (outing as { document_id: number }).document_id),
    ),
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
    // Newest first. The snowshoe tour of the same route gets none, and so does the hike: the
    // route has no hiking tour.
    expect(data?.tours).toEqual({ [tourId("skitouring")]: [1864292, 1725686] });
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

  it("stores an empty set when nothing is listed", async () => {
    const result = await runReports({ withDb, camptocamp: fakeCamptocamp({}), now: () => T1 });
    expect(result).toMatchObject({ listed: 0, fetched: 0, tours: 0 });
    expect(await loadRecentReports(db, result.version)).toEqual({ reports: {}, tours: {} });
  });
});
