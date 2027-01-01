import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filterTours, tourMarkers, tourSummary, type DayData } from "@/lib/tours/filter";
import type { Tour } from "@/lib/tours/loaded";
import { packTours, unpackTours } from "@/lib/tours/pack";
import type { TourSummary } from "@/lib/tours/summary";
import { parseTourSearch } from "@/lib/tour-search";
import { decodeTravelRow } from "@/lib/travel/rows";
import type { Db } from "@/server/db/query";
import { loadTravelDay, travelMeta } from "@/server/travel/store";
import * as schema from "@/server/db/schema";
import { seedSample } from "./sample";
import { liveVersions } from "@/server/versions";
import { findTour, loadTours } from "./load";

/** No travel times, weather, avalanche bulletin, measured snow or reports for the day. */
const NO_DATA: DayData = {
  travel: null,
  weather: null,
  avalanche: null,
  snow: null,
  reports: null,
  closures: null,
  firing: null,
  links: null,
};

let client: PGlite;
let db: Db;

const NOW = new Date("2026-12-14T03:00:00Z");

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await seedSample(db, NOW, "2026-12-14");
}, 60_000);

afterAll(async () => {
  await client.close();
});

const search = async (params: Record<string, string | string[]>) => {
  const parsed = parseTourSearch(params);
  return filterTours(await loadTours(db, parsed.activity), parsed, NO_DATA);
};
const titles = async (params: Record<string, string | string[]>) =>
  (await search(params)).tours.map((tour) => tour.title);

describe("loadTours", () => {
  it("loads every tour of an activity with its access points", async () => {
    const tours = await loadTours(db, "skitouring");
    expect(tours).toHaveLength(4);
    const traverse = tours.find((tour) => tour.routeType === "traverse");
    expect(traverse?.accessPoints.map((point) => point.stops.map((stop) => stop.name))).toEqual([
      ["Oberalppass"],
      ["Andermatt"],
    ]);
  });

  it("tells a stop right there from one that is only near", async () => {
    const ends = async () =>
      (await loadTours(db, "skitouring")).find((tour) => tour.routeType === "traverse")?.accessPoints ?? [];
    const [start] = await ends();
    if (!start) {
      throw new Error("no sample traverse");
    }
    const place = (distance: number) =>
      db.execute(sql`UPDATE nodes SET nearest_stop_m = ${distance} WHERE id = ${start.id}`);
    try {
      await place(1700);
      expect((await ends())[0]).toMatchObject({ stops: [{ name: "Oberalppass" }], stopIsThere: false, remote: null });
      await place(500);
      expect((await ends())[0]).toMatchObject({ stops: [{ name: "Oberalppass" }], stopIsThere: true, remote: null });
    } finally {
      await place(0);
    }
  });

  it("loads the stops to try next after the nearest, in their order", async () => {
    const start = async () =>
      (await loadTours(db, "skitouring")).find((tour) => tour.routeType === "traverse")?.accessPoints[0];
    const id = (await start())?.id ?? 0;
    const next = (stops: string) => db.execute(sql`UPDATE nodes SET next_stop_ids = ${stops}::text[] WHERE id = ${id}`);
    try {
      await next("{8501006,8501003}");
      expect((await start())?.stops.map(({ name }) => name)).toEqual(["Oberalppass", "Färnigen", "Andermatt"]);
    } finally {
      await next("{}");
    }
  });

  it("loads the summits, passes and huts as weather points, highest first", async () => {
    const tours = await loadTours(db, "skitouring");
    const withPoints = tours.filter((tour) => tour.points.length > 0);
    expect(withPoints.length).toBeGreaterThan(0);
    for (const tour of withPoints) {
      const elevations = tour.points.map((point) => point.elevationM ?? 0);
      expect(elevations).toEqual([...elevations].sort((a, b) => b - a));
    }
  });

  it("loads each waypoint's forecast page: a summit's own, a start's village's", async () => {
    const traverse = (await loadTours(db, "skitouring")).find((tour) => tour.routeType === "traverse");
    expect(traverse?.accessPoints.map((point) => point.forecastPage)).toEqual([
      { place: "andermatt/6490", locality: "Andermatt" },
      { place: "andermatt/6490", locality: "Andermatt" },
    ]);
    expect(traverse?.points.map((point) => [point.name, point.forecastPage])).toEqual([
      ["Six Madun", { place: "six-madun", locality: null }],
      ["Martschalstock", null],
      ["Maighels Camona da  CAS", null],
    ]);
  });

  it("loads the order one does a tour in, along the line or else by the shortest way", async () => {
    const traverse = (await loadTours(db, "snowshoeing")).find((tour) => tour.routeType === "traverse");
    const names = new Map([...(traverse?.accessPoints ?? []), ...(traverse?.points ?? [])].map((p) => [p.id, p.name]));
    expect(traverse?.waypointOrder?.map((id) => names.get(id))).toEqual(["Les Paccots", "Niremont", "Semsales - gare"]);
    // Without a line, the shortest way: Oberalppass over the hut and both summits to Andermatt.
    const skiTraverse = (await loadTours(db, "skitouring")).find((tour) => tour.routeType === "traverse");
    const skiNames = new Map(
      [...(skiTraverse?.accessPoints ?? []), ...(skiTraverse?.points ?? [])].map((p) => [p.id, p.name]),
    );
    expect(skiTraverse?.waypointOrder?.map((id) => skiNames.get(id))[0]).toBe("Oberalppass, Bahnhof");
    expect(skiTraverse?.waypointOrder?.map((id) => skiNames.get(id)).at(-1)).toBe("Andermatt");
  });

  it("survives the compact cached form unchanged, in about 210 bytes per tour", async () => {
    for (const activity of ["skitouring", "snowshoeing", "mountain_biking", "hiking"] as const) {
      const tours = await loadTours(db, activity);
      const packed = packTours(activity, tours);
      expect(unpackTours(packed)).toEqual(tours);
      // Next's data cache bills reads per 8 KB. The stop table is shared by all tours (about
      // 800 stops); each tour adds its own part, so 3,800 ski tours stay under about 900 KB, about 90 KB of them titles in other languages.
      expect(JSON.stringify(packed.tours).length / tours.length).toBeLessThan(215);
    }
  });

  it("keeps the link to an approach in the compact form, to a route's page or a crag's", async () => {
    const [climb] = await loadTours(db, "rock_climbing");
    if (!climb) {
      throw new Error("the sample has no climb");
    }
    const tours = [climb, { ...climb, approachUrl: "https://www.camptocamp.org/waypoints/277387/fr" }];
    expect(climb.approachUrl).toContain("/routes/");
    expect(unpackTours(packTours("rock_climbing", tours))).toEqual(tours);
  });

  it("lists a hike that belongs to two signposted routes once, with a link to the other", async () => {
    const hikes = (await search({ activity: "hike" })).tours.filter((tour) => tour.site === "SchweizMobil");
    expect(hikes).toMatchObject([
      {
        title: "Pazolastock-Rheinquelle-Weg",
        grade: { value: { label: "T2" } },
        similar: [
          {
            title: "Rheinquelle-Rundweg",
            url: "https://schweizmobil.ch/de/wanderland/route-9676",
            site: "SchweizMobil",
          },
        ],
      },
    ]);
  });

  it("finds a tour by its ID, and one listed under another's ID there", async () => {
    const listed = (await loadTours(db, "hiking")).find(({ title }) => title === "Pazolastock-Rheinquelle-Weg");
    const other = listed?.alsoAt[0];
    expect(await findTour(db, listed?.id ?? 0)).toEqual({
      activity: "hiking",
      listedAs: listed?.id,
      stated: { ascentMin: null, descentMin: null, walkingMin: 265, walkingBackMin: 265 },
      surface: { paved: 0.09, unpaved: 8.59, singleTrail: 0, unknown: 0 },
      stops: {},
      stopDistances: expect.any(Array) as unknown[],
    });
    expect(await findTour(db, other?.id ?? 0)).toMatchObject({ activity: "hiking", listedAs: listed?.id });
    expect(await findTour(db, 2 ** 31 - 1)).toBeNull();
  });

  it("reads the times the source states, none of a tour without any", async () => {
    const statedOf = async (activity: "snowshoeing" | "skitouring", title: string) => {
      const tour = (await loadTours(db, activity)).find((candidate) => candidate.title.includes(title));
      return (await findTour(db, tour?.id ?? 0))?.stated;
    };
    const none = { ascentMin: null, descentMin: null, walkingMin: null, walkingBackMin: null };
    expect(await statedOf("snowshoeing", "Von Les Rosalys")).toEqual({ ...none, ascentMin: 210, descentMin: 150 });
    expect(await statedOf("snowshoeing", "Realp-Goldfinger")).toMatchObject({ walkingMin: 70 });
    expect(await statedOf("skitouring", "Badus")).toEqual(none);
  });

  it("has the length the source states, as stated, without the rounding errors of a float", async () => {
    const tours = unpackTours(packTours("snowshoeing", await loadTours(db, "snowshoeing")));
    const lengthOf = (title: string) => tours.find((tour) => tour.title.includes(title))?.distanceKm;
    expect(lengthOf("Realp-Goldfinger")).toBe(2.2);
    expect(lengthOf("Von Les Rosalys")).toBeNull();
  });

  it("has the stop right at a waypoint, not one farther away", async () => {
    const tour = (await loadTours(db, "skitouring")).find(({ title }) => title.includes("Maighels"));
    const { stops } = (await findTour(db, tour?.id ?? 0)) ?? {};
    const at = tour?.accessPoints.map(({ id, name }) => [name, stops?.[id]?.name]) ?? [];
    expect(Object.fromEntries(at)).toEqual({ Andermatt: "Andermatt", "Oberalppass, Bahnhof": "Oberalppass" });
    const hike = (await loadTours(db, "hiking")).find(({ title }) => title.includes("Niremont"));
    const onTheWay = (await findTour(db, hike?.id ?? 0))?.stops ?? {};
    expect(onTheWay[hike?.points[0]?.id ?? 0]).toEqual({ id: "8501010", name: "Niremont" });
  });

  it("has how far the stops of its starts and ends are: on foot, or straight without a path", async () => {
    const tour = (await loadTours(db, "skitouring")).find(({ title }) => title.includes("Maighels"));
    const id = tour?.id ?? 0;
    const start = tour?.accessPoints[0];
    const placeId = start?.id ?? 0;
    const stopId = start?.stops[0]?.id ?? "";
    const distance = async () =>
      (await findTour(db, id))?.stopDistances.find((walk) => walk.placeId === placeId && walk.stopId === stopId);
    await db.execute(sql`DELETE FROM stop_walks WHERE node_id = ${placeId}`);
    const straight = await distance();
    expect(straight).toEqual({ placeId, stopId, distanceM: expect.any(Number) as number, climb: null });
    await db.insert(schema.stopWalks).values({
      nodeId: placeId,
      stopId,
      distanceM: 1700,
      ascentM: 40,
      descentM: 10,
      minutes: 25,
    });
    expect(await distance()).toEqual({ placeId, stopId, distanceM: 1700, climb: { ascentM: 40, descentM: 10 } });
  });

  it("names every import and the walks, the key its cache is kept under", async () => {
    expect((await liveVersions(db)).tours).toBe(Array(10).fill(NOW.toISOString()).join("|"));
  });
});

describe("loadTours with a source the app doesn't know yet", () => {
  it("leaves its tours out instead of failing", async () => {
    const setSource = (from: string, to: string) =>
      db.transaction(async (tx) => {
        await tx.execute(sql`UPDATE source_records SET source = ${to} WHERE source = ${from}`);
        await tx.execute(sql`UPDATE leg_links SET source = ${to} WHERE source = ${from}`);
      });
    await setSource("mountainbikeland", "newer-source");
    try {
      const tours = await loadTours(db, "mountain_biking");
      expect(tours).toEqual([]);
      expect(packTours("mountain_biking", tours).tours).toEqual([]);
    } finally {
      await setSource("newer-source", "mountainbikeland");
    }
    expect(await loadTours(db, "mountain_biking")).toHaveLength(1);
  });
});

describe("filterTours on the sample tours", () => {
  it("lists the tours of an activity with their sourced values", async () => {
    const results = await search({ activity: "ski-tour" });
    expect(results.total).toBe(4);
    const gruebe = results.tours.find((tour) => tour.url.includes("/48889/"));
    expect(gruebe).toMatchObject({
      activity: "skitouring",
      grade: { value: { label: "WS+", original: "PD+" }, method: "parsed", source: { name: "Camptocamp" } },
      ascentM: { value: 1250, method: "stated", asOf: NOW.toISOString() },
      travel: null,
    });
    expect(gruebe).not.toHaveProperty("duration");
    expect(gruebe?.grade?.license.name).toBe("CC BY-SA 3.0");
  });

  it("credits a Mountainbikeland ride to its source, its highest point as calculated", async () => {
    const { tours } = await search({ activity: "mountain-bike-tour" });
    expect(tours).toHaveLength(1);
    expect(tours[0]).toMatchObject({
      title: "Furka Bike",
      site: "SchweizMobil",
      url: "https://schweizmobil.ch/de/mountainbikeland/route-409",
      ascentM: { value: 1300, method: "stated", source: { name: "Mountainbikeland Schweiz (ASTRA)" } },
      highestPointM: { method: "calculated" },
    });
  });

  it("has no reports for a tour that isn't on Camptocamp, and hides it when only those with one are asked for", async () => {
    const reports = { data: { reports: {}, tours: {} }, today: "2026-12-14", asOf: NOW.toISOString() };
    const mtb = async (params: Record<string, string>) => {
      const parsed = parseTourSearch({ activity: "mountain-bike-tour", ...params });
      return filterTours(await loadTours(db, parsed.activity), parsed, { ...NO_DATA, reports }).tours;
    };
    expect((await mtb({})).map((tour) => tour.reports)).toEqual([null]);
    expect(await mtb({ reports: "recent" })).toEqual([]);
  });

  it("filters by grade on the activity's scale, without tours that have none", async () => {
    const all = await titles({ activity: "ski-tour" });
    const { tours } = await search({ activity: "ski-tour", "grade-max": "1" });
    expect(tours.length).toBeLessThan(all.length);
    expect(tours.every((tour) => tour.grade !== null)).toBe(true);
  });

  it("sorts by ascent, least first", async () => {
    const { tours } = await search({ activity: "ski-tour", sort: "ascent" });
    const ascents = tours.flatMap((tour) => (tour.ascentM ? [tour.ascentM.value] : []));
    expect(ascents).toEqual([...ascents].sort((a, b) => a - b));
  });

  it("sorts by any column either way, unknown values last", async () => {
    const values = async (sort: string, order: string, pick: (tour: TourSummary) => number | string | null) =>
      (await search({ activity: "ski-tour", sort, order, unknown: "show" })).tours.map(pick);
    const ranks = await values("grade", "desc", (tour) => tour.grade?.value.rank ?? null);
    const known = ranks.filter((rank) => rank !== null);
    expect(known).toEqual([...known].sort((a, b) => Number(b) - Number(a)));
    expect(ranks.slice(known.length).every((rank) => rank === null)).toBe(true);
    const names = await values("name", "desc", (tour) => tour.title);
    expect(names).toEqual([...names].sort((a, b) => String(b).localeCompare(String(a), "de")));
  });

  it("filters by ascent", async () => {
    const { tours } = await search({ activity: "ski-tour", "ascent-min": "800", "ascent-max": "1100" });
    expect(tours.map((tour) => tour.ascentM?.value).sort()).toEqual([1100, 900]);
  });

  it("counts the activity's tours next to the matches", async () => {
    const results = await search({ activity: "ski-tour", "ascent-max": "1000" });
    expect(results).toMatchObject({ total: 2, available: 4 });
  });

  it("lists snowshoe tours with WT grades", async () => {
    const { tours, total } = await search({ activity: "snowshoe-tour", "grade-max": "2" });
    expect(total).toBe(2);
    expect(tours.map((tour) => tour.grade?.value.label).sort()).toEqual(["WT1", "WT2"]);
  });

  it("links the other routes to the same target, in the order of their numbers", async () => {
    const [moleson] = (await loadTours(db, "snowshoeing")).filter((tour) => tour.sources[0].source === "swisstopo");
    if (!moleson) {
      throw new Error("no sample tour of swisstopo");
    }
    const [start] = moleson.accessPoints;
    const route = (id: number, north: number): Tour => ({
      ...moleson,
      id,
      title: `Crête du Moléson: Route ${id}`,
      accessPoints: start ? [{ ...start, position: { ...start.position, lat: start.position.lat + north } }] : [],
    });
    const elsewhere = { ...route(9003, 0), points: [] };
    const tours = [moleson, route(9001, 0.1), route(9002, 0.01), elsewhere];
    // Also those the filters leave out.
    const parsed = parseTourSearch({ activity: "snowshoe-tour", "grade-max": "1" });
    expect(filterTours(tours, parsed, NO_DATA).total).toBe(0);
    const tour = tourSummary(tours, moleson.id, parsed, NO_DATA);
    expect(tour?.moreRoutes).toMatchObject([
      { id: 9001, title: "Route 9001", ascentM: { value: 810 }, grade: { value: "WT3-" } },
      { id: 9002, title: "Route 9002" },
    ]);
    // They have the same grade and start at the same longitude, so the IDs decide.
    expect(tour?.group).toEqual([moleson.id, 9001, 9002]);
    // Its own page is the title's link alone.
    expect(tour).toMatchObject({ site: "SAC", similar: [] });
    expect(tourMarkers(tours, parsed, NO_DATA)).toEqual([]);
    expect(tourMarkers(tours, { ...parsed, tour: 9001 }, NO_DATA)).toMatchObject([{ id: 9001 }]);
  });

  it("shows the reports of the Camptocamp entry merged into a tour", async () => {
    const [ride] = await loadTours(db, "mountain_biking");
    if (!ride) {
      throw new Error("no sample ride");
    }
    const link = {
      source: "camptocamp",
      url: "https://www.camptocamp.org/routes/5/fr",
      fetchedAt: NOW.toISOString(),
    } as const;
    const merged: Tour = { ...ride, alsoAt: [{ ...link, id: 77, title: "Furka", lang: "fr", titles: null }] };
    const report = { id: 1, date: "2026-12-10", rating: "good" };
    const reports = {
      data: { reports: { 1: report }, tours: { 77: [1] } },
      today: "2026-12-14",
      asOf: NOW.toISOString(),
    };
    const parsed = parseTourSearch({ activity: "mountain-bike-tour" });
    const [tour] = filterTours([merged], parsed, {
      ...NO_DATA,
      reports: reports as unknown as DayData["reports"],
    }).tours;
    expect(tour?.reports).toMatchObject({ value: [{ id: 1 }], source: { url: link.url } });
  });

  it("shows the last page when a link asks for a page past the end", async () => {
    const { tours, total, page } = await search({ activity: "ski-tour", page: "2" });
    expect(total).toBe(4);
    expect(page).toBe(1);
    expect(tours).toHaveLength(4);
  });
});

describe("filterTours with the sample travel times", () => {
  const withTravel = async (params: Record<string, string | string[]>) => {
    const parsed = parseTourSearch(params);
    const meta = await travelMeta(db);
    const entries = meta && (await loadTravelDay(db, meta.version, "8503000", "2026-12-15"));
    if (!entries) {
      throw new Error("no sample travel times");
    }
    const decode = (base64: string) => decodeTravelRow(Buffer.from(base64, "base64"));
    const travel = { date: "2026-12-15", out: decode(entries.out), back: decode(entries.back) };
    return filterTours(await loadTours(db, parsed.activity), parsed, { ...NO_DATA, travel });
  };

  it("gives each tour its travel time there and back, and sorts by it", async () => {
    const results = await withTravel({ activity: "ski-tour" });
    const gruebe = results.tours.find((tour) => tour.url.includes("/48889/"));
    // Gruebe is 150 minutes away each way, by every sample train: the earliest there counts,
    // and the latest back before twilight (sunset there about 16:45, so by 17:15).
    expect(gruebe?.travel).toMatchObject({
      minutes: 300,
      out: { departure: 5 * 60 + 30 },
      back: { departure: 17 * 60 },
    });
    const minutes = results.tours.map((tour) => tour.travel?.minutes);
    expect(minutes).toEqual([...minutes].sort((a = 0, b = 0) => a - b));
  });

  it("hides tours beyond the travel limit, there and back together", async () => {
    const all = await withTravel({ activity: "ski-tour" });
    const limited = await withTravel({ activity: "ski-tour", "travel-max": "6" });
    // Lauenen is 250 minutes away: 500 minutes there and back.
    expect(all.tours.some((tour) => tour.travel?.startStop.name === "Lauenen")).toBe(true);
    expect(limited.tours.some((tour) => tour.travel?.startStop.name === "Lauenen")).toBe(false);
  });
});
