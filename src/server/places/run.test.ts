import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { readVersion } from "@/server/db/versioned";
import { seedSample } from "@/server/tours/sample";
import { runLinks, type LinksOptions } from "./run";
import { currentPlaceLinks, placeNodes, savePlaceLinks, type Place } from "./store";

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);
const NOW = new Date("2026-12-29T04:20:00Z");

let badus: Place;
let sewen: Place;
let maighels: Place;
let lift: Place;

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, NOW, "2026-12-29");
  const huts = await placeNodes(db, "hut");
  const named = (part: string) => {
    const hut = huts.find(({ name }) => name.includes(part));
    if (!hut) {
      throw new Error(`No ${part} in the sample`);
    }
    return hut;
  };
  // The sample has no lift station: one of its starts becomes one.
  await db.execute(
    sql`UPDATE nodes SET place_kind = 'lift'
        WHERE id = (SELECT min(id) FROM nodes WHERE kind = 'access-point' AND place_kind IS DISTINCT FROM 'hut')`,
  );
  const [first] = await placeNodes(db, "lift");
  if (!first) {
    throw new Error("No lift in the sample");
  }
  lift = first;
  [badus, sewen, maighels] = [named("Badus"), named("Sewen"), named("Maighels")];
}, 60_000);

beforeEach(async () => {
  await savePlaceLinks(db, {}, NOW);
});

afterAll(async () => {
  await client.close();
});

/** Every page answers, except those in `gone`. */
function options(gone: string[] = []): LinksOptions & { opened: () => string[] } {
  const fetchMock = vi.fn(async (input: Parameters<typeof fetch>[0]) => {
    const url = String(input);
    return new Response("", { status: gone.includes(url) ? 404 : 200 });
  });
  return {
    withDb,
    osmHuts: async () => [
      { name: "Badushütte", position: badus.position, url: "https://badus.ch/" },
      { name: "Sewenhütte", position: sewen.position, url: "https://sewen.ch/" },
    ],
    camptocamp: {
      listHuts: async () => [{ id: "1", name: "Badushütte", position: badus.position }],
      getWaypoint: async (id) => ({ url: `https://c2c-${id}.ch` }),
    },
    sacHuts: () => [{ name: "Maighelshütte SAC", position: maighels.position, url: "https://www.sac-cas.ch/m" }],
    lifts: async () => ({ stops: [], openStreetMap: [], timetable: new Map() }),
    centers: {},
    check: { fetch: fetchMock, sleep: async () => {} },
    now: () => NOW,
    opened: () => fetchMock.mock.calls.map(([url]) => String(url)),
  };
}

describe("runLinks", () => {
  it("takes OpenStreetMap's website first, then Camptocamp's, and opens only those it needs", async () => {
    const run = options();
    const result = await runLinks(run);
    expect(result).toMatchObject({
      huts: { places: 3, linked: { openstreetmap: 2, camptocamp: 1, sac: 0 } },
      problems: [],
    });
    expect(await currentPlaceLinks(db)).toEqual({
      [badus.id]: { url: "https://badus.ch/", source: "openstreetmap" },
      [sewen.id]: { url: "https://sewen.ch/", source: "openstreetmap" },
      // Camptocamp's own waypoint: found by its ID.
      [maighels.id]: { url: `https://c2c-${maighels.camptocampId}.ch/`, source: "camptocamp" },
    });
    expect(run.opened()).toHaveLength(3);
  });

  it("links a lift to its company's website, by the next source where a page is gone", async () => {
    const run: LinksOptions = {
      ...options(["https://timetable.ch/"]),
      lifts: async () => ({
        stops: [{ id: "8530000", company: "9999", position: lift.position }],
        openStreetMap: [{ position: lift.position, url: "https://osm.ch/lift" }],
        timetable: new Map([["8530000", "https://timetable.ch/"]]),
      }),
    };
    const { lifts } = await runLinks(run);
    expect(lifts.linked).toMatchObject({ timetable: 0, openstreetmap: 1, "by-hand": 0 });
    expect((await currentPlaceLinks(db))[lift.id]).toEqual({ url: "https://osm.ch/lift", source: "openstreetmap" });
  });

  it("links a lift stop without timetable data beside a hut, but no bus stop", async () => {
    const timetable = new Map([["8531022", "https://titlis.ch/"]]);
    await db.execute(sql`INSERT INTO stops (id, name, position, has_timetable) VALUES
      ('8531022', 'Jochstock', ST_SetSRID(ST_MakePoint(8.4, 46.8), 4326), false),
      ('8531099', 'Bus', ST_SetSRID(ST_MakePoint(8.4, 46.8), 4326), false)`);
    await db.execute(sql`UPDATE nodes SET untimed_stop_id = '8531022' WHERE id = ${badus.id}`);
    await db.execute(sql`UPDATE nodes SET untimed_stop_id = '8531099' WHERE id = ${sewen.id}`);
    const stops = [{ id: "8531022", company: "9999", position: { lon: 8.4, lat: 46.8 } }];
    await runLinks({ ...options(), lifts: async () => ({ stops, openStreetMap: [], timetable }) });
    const links = await currentPlaceLinks(db);
    expect(Object.entries(links).filter(([key]) => key.startsWith("stop-"))).toEqual([
      ["stop-8531022", { url: "https://titlis.ch/", source: "timetable" }],
    ]);
    expect(links[badus.id]?.url).toBe("https://badus.ch/");
    await db.execute(sql`UPDATE nodes SET untimed_stop_id = NULL WHERE id IN (${badus.id}, ${sewen.id})`);
  });

  it("shows a page that leads to another site for a lift, not for a hut", async () => {
    const moved = vi.fn(async () => {
      const response = new Response("");
      Object.defineProperty(response, "url", { value: "https://other.ch/" });
      return response;
    });
    const result = await runLinks({
      ...options(),
      lifts: async () => ({
        stops: [{ id: "8530000", company: "9999", position: lift.position }],
        openStreetMap: [{ position: lift.position, url: "https://osm.ch/lift" }],
        timetable: new Map([["8530000", "https://timetable.ch/"]]),
      }),
      check: { fetch: moved, sleep: async () => {} },
    });
    expect(await currentPlaceLinks(db)).toEqual({ [lift.id]: { url: "https://timetable.ch/", source: "timetable" } });
    expect(result.problems).toContainEqual(expect.objectContaining({ url: "https://timetable.ch/", state: "moved" }));
  });

  it("links a cross-country trail's local website by the trail's number, and shows a gone page for one more run", async () => {
    const centers = { "471": "https://center.ch/", "472": "https://center.ch/", "473": "https://lost.ch/" };
    const { centers: linked } = await runLinks({ ...options(["https://lost.ch/"]), centers });
    expect(linked).toEqual({ kind: "centers", places: 3, linked: { centers: 2 } });
    const trails = async () => Object.entries(await currentPlaceLinks(db)).filter(([key]) => key.startsWith("trail-"));
    expect(await trails()).toEqual([
      ["trail-471", { url: "https://center.ch/", source: "centers" }],
      ["trail-472", { url: "https://center.ch/", source: "centers" }],
    ]);
    await runLinks({ ...options(["https://center.ch/", "https://lost.ch/"]), centers });
    expect(await trails()).toMatchObject([
      ["trail-471", { gone: true }],
      ["trail-472", { gone: true }],
    ]);
  });

  it("falls back to the next source where a page is gone", async () => {
    const lost = `https://c2c-${maighels.camptocampId}.ch/`;
    const result = await runLinks(options(["https://badus.ch/", lost]));
    expect(await currentPlaceLinks(db)).toMatchObject({
      [badus.id]: { url: "https://c2c-1.ch/", source: "camptocamp" },
      [maighels.id]: { url: "https://www.sac-cas.ch/m", source: "sac" },
    });
    expect(result.problems.map(({ url, state }) => [url, state])).toEqual([
      ["https://badus.ch/", "gone"],
      [lost, "gone"],
    ]);
  });

  it("shows a page that is gone for one more run", async () => {
    await runLinks(options());
    await runLinks(options(["https://badus.ch/"]));
    const links = async () => (await currentPlaceLinks(db))[badus.id];
    expect(await links()).toEqual({ url: "https://badus.ch/", source: "openstreetmap", gone: true });
    await runLinks(options(["https://badus.ch/"]));
    expect(await links()).toEqual({ url: "https://c2c-1.ch/", source: "camptocamp" });
  });

  it("fails without changing anything when a source fails or most links are missing", async () => {
    await runLinks(options());
    const before = await readVersion(db, "links");
    const failing = { ...options(), osmHuts: () => Promise.reject(new Error("down")) };
    await expect(runLinks(failing)).rejects.toThrow("down");
    const empty = {
      ...options(),
      osmHuts: async () => [],
      camptocamp: { listHuts: async () => [], getWaypoint: async () => null },
    };
    await expect(runLinks(empty)).rejects.toThrow("Only 1 huts have a link, 3 had one before");
    expect(await readVersion(db, "links")).toEqual(before);
  });
});
