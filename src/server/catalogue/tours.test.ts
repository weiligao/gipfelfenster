import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filterTours } from "@/lib/catalogue/tour-filter";
import { packTours, unpackTours } from "@/lib/catalogue/tour-pack";
import { parseTourSearch } from "@/lib/tour-search";
import { decodeTravelRow } from "@/lib/travel/rows";
import type { Db } from "@/server/db/query";
import { loadTravelDay, travelMeta } from "@/server/travel/store";
import * as schema from "@/server/db/schema";
import { seedSample } from "./sample";
import { catalogueVersion, loadTours } from "./tours";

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
  return filterTours(await loadTours(db, parsed.activity), parsed, null);
};
const titles = async (params: Record<string, string | string[]>) =>
  (await search(params)).tours.map((tour) => tour.title);

describe("loadTours", () => {
  it("loads every tour of an activity with its access points and the share of time going up", async () => {
    const tours = await loadTours(db, "skitouring");
    expect(tours).toHaveLength(4);
    const traverse = tours.find((tour) => tour.routeType === "traverse");
    expect(traverse?.accessPoints.map((point) => point.stops.map((stop) => stop.name))).toEqual([
      ["Oberalppass"],
      ["Andermatt"],
    ]);
    const gruebe = tours.find((tour) => tour.url.includes("/48889/"));
    // Up and down 1'250 m: up takes longer (4 units/h) than down (10 units/h).
    expect(gruebe?.ascentShare).toBeGreaterThan(0.6);
    expect(gruebe?.ascentShare).toBeLessThan(0.8);
    expect(gruebe?.stopsAsOf).toBe(NOW.toISOString());
  });

  it("survives the compact cached form unchanged, in under 200 bytes per tour", async () => {
    for (const activity of ["skitouring", "snowshoeing"] as const) {
      const tours = await loadTours(db, activity);
      const packed = packTours(activity, tours);
      expect(unpackTours(packed)).toEqual(tours);
      // Next's data cache bills reads per 8 KB. The stop table is shared by all tours (about
      // 800 stops); each tour adds its own part, so 3,800 ski tours stay under about 750 KB.
      expect(JSON.stringify(packed.tours).length / tours.length).toBeLessThan(200);
    }
  });

  it("names the catalogue import, the key its cache is kept under", async () => {
    expect(await catalogueVersion(db)).toBe(NOW.toISOString());
  });
});

describe("filterTours on the sample catalogue", () => {
  it("lists the tours of an activity with their sourced values", async () => {
    const results = await search({ activity: "skitouring" });
    expect(results.total).toBe(4);
    const gruebe = results.tours.find((tour) => tour.url.includes("/48889/"));
    expect(gruebe).toMatchObject({
      activity: "skitouring",
      routeType: "round-trip",
      grade: { value: { label: "WS+", original: "PD+" }, method: "parsed", source: { name: "Camptocamp" } },
      ascentM: { value: 1250, method: "stated", asOf: NOW.toISOString() },
      // 326 min moving time plus the default 20 % buffer (391), rounded up to the half hour.
      duration: { value: 420, method: "calculated" },
      stops: [{ id: "8501001", name: "Gruebe", distanceM: { method: "calculated" } }],
    });
    expect(gruebe?.grade?.licence.name).toBe("CC BY-SA 3.0");
  });

  it("lists both ends of a traverse, nearest first", async () => {
    const { tours } = await search({ activity: "skitouring" });
    const traverse = tours.find((tour) => tour.routeType === "traverse");
    expect(traverse?.stops.map((stop) => stop.name)).toEqual(["Oberalppass", "Andermatt"]);
  });

  it("filters by grade on the activity's scale, keeping tours without a grade unless hidden", async () => {
    const all = await titles({ activity: "skitouring" });
    const easy = await titles({ activity: "skitouring", skiGrade: ["L"] });
    const ungraded = all.filter((title) => !easy.includes(title));
    expect(easy.length).toBeLessThan(all.length);
    expect(ungraded.length).toBeGreaterThan(0);
    const { tours } = await search({ activity: "skitouring", skiGrade: ["L"], unknown: "hide" });
    expect(tours.length).toBe(easy.length - 1);
    expect(tours.every((tour) => tour.grade !== null)).toBe(true);
  });

  it("filters by ascent", async () => {
    const { tours } = await search({ activity: "skitouring", ascentMin: "800", ascentMax: "1100", unknown: "hide" });
    expect(tours.map((tour) => tour.ascentM?.value).sort()).toEqual([1100, 900]);
  });

  it("counts the activity's tours next to the matches", async () => {
    const results = await search({ activity: "skitouring", ascentMax: "1000", unknown: "hide" });
    expect(results).toMatchObject({ total: 2, available: 4 });
  });

  it("filters by duration including the buffer, the same way it shows it", async () => {
    // Gruebe: 326 min moving time; shown as 420 with 20 %, 360 with 10 %, 330 with 0 %.
    const gruebe = (params: Record<string, string>) =>
      search({ activity: "skitouring", ...params }).then(({ tours }) => tours.some((t) => t.url.includes("/48889/")));
    expect(await gruebe({ hoursMax: "6.5" })).toBe(false);
    expect(await gruebe({ hoursMax: "6.5", buffer: "10" })).toBe(true);
    expect(await gruebe({ hoursMin: "5.5", hoursMax: "6.5", buffer: "10" })).toBe(true);
    expect(await gruebe({ hoursMin: "6.5" })).toBe(true);
    const { tours } = await search({ activity: "skitouring", hoursMax: "6.5", buffer: "0" });
    expect(tours.find((t) => t.url.includes("/48889/"))?.duration?.value).toBe(330);
  });

  it("lists snowshoe tours with WT grades", async () => {
    const { tours, total } = await search({ activity: "snowshoeing", snowshoeGrade: ["WT1", "WT2"] });
    expect(total).toBe(2);
    expect(tours.map((tour) => tour.grade?.value.label).sort()).toEqual(["WT1", "WT2"]);
  });

  it("shows all results when a link asks for more pages than they have", async () => {
    const { tours, total, page } = await search({ activity: "skitouring", page: "2" });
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
    const travel = { out: decode(entries.out), back: decode(entries.back) };
    return filterTours(await loadTours(db, parsed.activity), parsed, travel);
  };

  it("plans each tour's day and sorts by travel time", async () => {
    const results = await withTravel({ activity: "skitouring" });
    const first = results.tours[0];
    expect(first?.day?.outbound.departure).toBe(6 * 60 + 30);
    const travel = results.tours.flatMap((tour) =>
      tour.day?.home ? [tour.day.outbound.arrival - tour.day.outbound.departure] : [],
    );
    expect(travel).toEqual([...travel].sort((a, b) => a - b));
  });

  it("hides tours beyond the travel limit, there and back together", async () => {
    const all = await withTravel({ activity: "skitouring" });
    const limited = await withTravel({ activity: "skitouring", travelMax: "6" });
    // Lauenen is 250 minutes away: 500 minutes there and back.
    expect(all.tours.some((tour) => tour.day?.startStop.name === "Lauenen")).toBe(true);
    expect(limited.tours.some((tour) => tour.day?.startStop.name === "Lauenen")).toBe(false);
  });
});
