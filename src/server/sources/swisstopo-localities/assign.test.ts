import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { asc, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import type { Locality } from "@/lib/sources/swisstopo-localities/localities";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { writeDayTours } from "@/server/sources/camptocamp/store";
import { assignLocalities } from "./assign";

let client: PGlite;
let db: Db;

const T1 = new Date("2026-12-14T03:00:00Z");

// Three localities: Andermatt (has a page), Hospental (pretend it hasn't) and Adelboden.
const LOCALITIES: Locality[] = [
  { name: "Andermatt", postcode: "6490", position: { lon: 8.5963, lat: 46.6355 } },
  { name: "Hospental", postcode: "6493", position: { lon: 8.5678, lat: 46.6187 } },
  { name: "Adelboden", postcode: "3715", position: { lon: 7.5596, lat: 46.4921 } },
];

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  await writeDayTours(
    db,
    [route48889, route157754].map((raw) => mapRoute(raw, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

const accessPoints = () =>
  db
    .select({
      name: schema.nodes.name,
      locality: schema.nodes.localityName,
      place: schema.nodes.forecastPlace,
      exists: schema.nodes.forecastPageExists,
      checkedAt: schema.nodes.forecastPageCheckedAt,
    })
    .from(schema.nodes)
    .where(sql`kind = 'access-point'`)
    .orderBy(asc(schema.nodes.name));

describe("assignLocalities", () => {
  it("gives each access point its nearest locality and checks each page once", async () => {
    const check = vi.fn((place: string) => Promise.resolve(place !== "hospental/6493"));
    const result = await assignLocalities(db, LOCALITIES, check, T1);
    // Gruebe → Adelboden; Oberalppass and Andermatt (157754) → Andermatt.
    expect(result).toEqual({ accessPoints: 3, checked: 2, found: 2 });
    expect(check.mock.calls.map(([place]) => place).sort()).toEqual(["adelboden/3715", "andermatt/6490"]);
    expect(await accessPoints()).toEqual([
      { name: "Andermatt", locality: "Andermatt", place: "andermatt/6490", exists: true, checkedAt: T1 },
      { name: "Gruebe (Färmeltal)", locality: "Adelboden", place: "adelboden/3715", exists: true, checkedAt: T1 },
      { name: "Oberalppass", locality: "Andermatt", place: "andermatt/6490", exists: true, checkedAt: T1 },
    ]);
  });

  it("doesn't ask again until a page is due", async () => {
    const check = vi.fn(() => Promise.resolve(true));
    await assignLocalities(db, LOCALITIES, check, new Date("2027-03-01T03:00:00Z"));
    expect(check).not.toHaveBeenCalled();
    await assignLocalities(db, LOCALITIES, check, new Date("2027-06-14T03:00:00Z"));
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("keeps what it knows when MeteoSwiss doesn't answer, and starts over for a new place", async () => {
    const T2 = new Date("2027-12-31T03:00:00Z");
    const noAnswer = vi.fn(() => Promise.resolve(null));
    await assignLocalities(db, LOCALITIES, noAnswer, T2);
    const [andermatt] = await accessPoints();
    expect(andermatt).toMatchObject({ exists: true, checkedAt: new Date("2027-06-14T03:00:00Z") });

    // Without Andermatt in the directory, its access points move to Hospental, which has no page.
    const check = vi.fn((place: string) => Promise.resolve(place !== "hospental/6493"));
    await assignLocalities(db, LOCALITIES.slice(1), check, T2);
    expect((await accessPoints())[0]).toMatchObject({ locality: "Hospental", place: "hospental/6493", exists: false });
  });
});
