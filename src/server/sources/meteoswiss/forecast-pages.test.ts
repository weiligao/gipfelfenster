import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import type { ForecastPoint } from "@/lib/sources/meteoswiss/points";
import type { Locality } from "@/lib/sources/swisstopo-localities/localities";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { writeDayTours } from "@/server/sources/camptocamp/store";
import { writeLegs, writePlaces } from "@/server/tours/store";
import { assignForecastPages } from "./forecast-pages";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

let client: PGlite;
let db: Db;

const T1 = new Date("2026-12-14T03:00:00Z");

// Three localities: Andermatt (has a page), Hospental (pretend it hasn't) and Adelboden.
const LOCALITIES: Locality[] = [
  { name: "Andermatt", postcode: "6490", position: { lon: 8.5963, lat: 46.6355 } },
  { name: "Hospental", postcode: "6493", position: { lon: 8.5678, lat: 46.6187 } },
  { name: "Adelboden", postcode: "3715", position: { lon: 7.5596, lat: 46.4921 } },
];
// Three of MeteoSwiss's points of interest, as in its list: the pass is a start of 157754,
// the hut is on its way.
const POINTS: ForecastPoint[] = [
  { name: "Oberalppass", elevationM: 2044, position: { lon: 8.671208, lat: 46.658669 } },
  { name: "Six Madun", elevationM: 2928, position: { lon: 8.663675, lat: 46.622506 } },
  { name: "Camona da Maighels CAS", elevationM: 2310, position: { lon: 8.690111, lat: 46.625339 } },
];
const SOURCES = { localities: LOCALITIES, villages: LOCALITIES, points: POINTS };

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await writeDayTours(
    db,
    [route48889, route157754].map((raw) => mapRoute(raw, NO_NAMES, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

const waypoints = () =>
  db
    .select({
      name: schema.nodes.name,
      locality: schema.nodes.localityName,
      place: schema.nodes.forecastPlace,
      exists: schema.nodes.forecastPageExists,
      checkedAt: schema.nodes.forecastPageCheckedAt,
    })
    .from(schema.nodes)
    .where(sql`kind IN ('access-point', 'summit', 'pass', 'hut')`)
    .orderBy(asc(schema.nodes.name));

describe("assignForecastPages", () => {
  it("gives points of interest their own page, other starts their locality's, and checks each page once", async () => {
    const check = vi.fn((place: string) => Promise.resolve(place !== "hospental/6493"));
    const result = await assignForecastPages(db, SOURCES, check, T1);
    expect(result).toEqual({ waypoints: 7, ownPages: 3, checked: 5, found: 5 });
    expect(check.mock.calls.map(([place]) => place).sort()).toEqual([
      "adelboden/3715",
      "andermatt/6490",
      "camona-da-maighels-cas",
      "oberalppass",
      "six-madun",
    ]);
    const none = { locality: null, place: null, exists: null, checkedAt: null };
    expect(await waypoints()).toEqual([
      { name: "Andermatt", locality: "Andermatt", place: "andermatt/6490", exists: true, checkedAt: T1 },
      { name: "Gruebe (Färmeltal)", locality: "Adelboden", place: "adelboden/3715", exists: true, checkedAt: T1 },
      // A summit MeteoSwiss doesn't know gets no village page.
      { name: "Landvogtehore / Klein Gsür", ...none },
      { name: "Maighels Camona da  CAS", locality: null, place: "camona-da-maighels-cas", exists: true, checkedAt: T1 },
      { name: "Martschalstock", ...none },
      { name: "Oberalppass", locality: null, place: "oberalppass", exists: true, checkedAt: T1 },
      { name: "Six Madun / Badus", locality: null, place: "six-madun", exists: true, checkedAt: T1 },
    ]);
  });

  it("gives a waypoint the village's page only where a tour starts or ends there, and never a hut", async () => {
    const mapping = mapRoute(route48889, NO_NAMES, T1.toISOString());
    const [tour] = mapping.ok ? mapping.tours : [];
    if (!tour) {
      throw new Error("the fixture isn't a tour");
    }
    const at = (kind: "lift" | "hut", externalId: string) => ({
      ...{ kind, externalId, name: externalId, elevationM: 1450 },
      position: { lon: 8.5963, lat: 46.6355 },
    });
    const [lift, hut, passed] = [at("lift", "start"), at("hut", "end"), at("lift", "between")];
    const leg = { ...tour, source: "wanderland" as const, accessPoints: [lift, hut], points: [lift, hut, passed] };
    const wanderland = eq(schema.nodes.source, "wanderland");
    try {
      const hasStop = await writePlaces(db, "wanderland", [leg], T1);
      await writeLegs(db, "wanderland", [leg], hasStop, T1);
      await assignForecastPages(db, SOURCES, () => Promise.resolve(true), T1);
      const rows = await db
        .select({ id: schema.nodes.externalId, locality: schema.nodes.localityName })
        .from(schema.nodes)
        .where(wanderland)
        .orderBy(asc(schema.nodes.externalId));
      expect(rows).toEqual([
        { id: "between", locality: null },
        { id: "end", locality: null },
        { id: "start", locality: "Andermatt" },
      ]);
    } finally {
      await db.delete(schema.legs).where(eq(schema.legs.source, "wanderland"));
      await db.delete(schema.nodes).where(wanderland);
    }
  });

  it("doesn't ask again until a page is due", async () => {
    const check = vi.fn(() => Promise.resolve(true));
    await assignForecastPages(db, SOURCES, check, new Date("2027-03-01T03:00:00Z"));
    expect(check).not.toHaveBeenCalled();
    await assignForecastPages(db, SOURCES, check, new Date("2027-06-14T03:00:00Z"));
    expect(check).toHaveBeenCalledTimes(5);
  });

  it("keeps what it knows when MeteoSwiss doesn't answer, and starts over for a new place", async () => {
    const T2 = new Date("2027-12-31T03:00:00Z");
    const noAnswer = vi.fn(() => Promise.resolve(null));
    await assignForecastPages(db, SOURCES, noAnswer, T2);
    const [andermatt] = await waypoints();
    expect(andermatt).toMatchObject({ exists: true, checkedAt: new Date("2027-06-14T03:00:00Z") });

    // Without Andermatt in the directory, its access points move to Hospental, which has no page.
    const check = vi.fn((place: string) => Promise.resolve(place !== "hospental/6493"));
    await assignForecastPages(db, { ...SOURCES, localities: LOCALITIES.slice(1) }, check, T2);
    expect((await waypoints())[0]).toMatchObject({ locality: "Hospental", place: "hospental/6493", exists: false });
  });

  it("links a village under MeteoSwiss's own name", async () => {
    const villages = LOCALITIES.map((village) =>
      village.name === "Andermatt" ? { ...village, name: "Andermatt (Uri)" } : village,
    );
    const check = vi.fn(() => Promise.resolve(true));
    await assignForecastPages(db, { ...SOURCES, villages }, check, T1);
    expect((await waypoints())[0]).toMatchObject({ locality: "Andermatt (Uri)", place: "andermatt-uri-/6490" });
  });
});
