import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route1489451 from "@/lib/sources/camptocamp/fixtures/route-1489451.json";
import winter from "@/lib/sources/slf/fixtures/bulletin-2026-12-15.json";
import type { WithDb } from "@/server/db/client";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { replaceStops, writeDayTours } from "@/server/sources/camptocamp/store";
import type { SlfClient } from "@/server/sources/slf/client";
import { waypointNodes } from "@/server/weather/store";
import { runAvalanche } from "./run";
import { avalancheMeta, loadAvalancheDay, loadDangerAreas } from "./store";
import { NamedPlaces } from "@/lib/tours/named-places";

/** Without swisstopo's names, a route has Camptocamp's waypoints. */
const NO_NAMES = new NamedPlaces([]);

let client: PGlite;
let db: Db;
const withDb: WithDb = (step) => step(db);

const T1 = new Date("2026-12-15T07:15:00Z");

/** Before 17:00 SLF has no bulletin for tomorrow: the same regions, without one. */
const NONE = {
  type: "FeatureCollection",
  features: winter.features.map(({ geometry, properties }) => ({
    type: "Feature",
    geometry,
    properties: { regions: properties.regions },
  })),
};

function fakeSlf(tomorrow: unknown = NONE) {
  const slf: SlfClient = {
    bulletin: vi.fn((activeAt: string) => Promise.resolve(activeAt.startsWith("2026-12-15") ? winter : tomorrow)),
  };
  return slf;
}

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
  // The Oberalp traverse (Urseren) and a tour near Semsales, in a region without a bulletin.
  await replaceStops(
    db,
    [
      { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 },
      { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 },
      { id: "8501007", name: "Les Paccots", lon: 6.949, lat: 46.523 },
      { id: "8501008", name: "Semsales", lon: 6.9269, lat: 46.574 },
    ],
    T1,
  );
  await writeDayTours(
    db,
    [route157754, route1489451].map((raw) => mapRoute(raw, NO_NAMES, T1.toISOString())),
    T1,
  );
}, 60_000);

afterAll(async () => {
  await client.close();
});

describe("runAvalanche", () => {
  it("stores today's bulletin with every weather point's region, and skips tomorrow before it is out", async () => {
    const slf = fakeSlf();
    const result = await runAvalanche({ withDb, client: slf, today: "2026-12-15", now: () => T1 });
    expect(slf.bulletin).toHaveBeenCalledWith("2026-12-15T11:00:00Z", "de");
    expect(slf.bulletin).toHaveBeenCalledWith("2026-12-16T11:00:00Z", "de");
    expect(result.days).toEqual([{ day: "2026-12-15", publishedAt: "2026-12-15T07:00:00Z", regions: 7 }]);

    const meta = await avalancheMeta(db);
    expect(meta).toMatchObject({ version: result.version, firstDate: "2026-12-15", lastDate: "2026-12-15" });
    const day = await loadAvalancheDay(db, result.version, "2026-12-15");
    const nodes = await waypointNodes(db);
    // Each weather point has a region: Nördliche Urseren, Südliches Tavetsch (the hut), the Vaud Prealps, or the Mittelland without a bulletin.
    expect(Object.keys(day?.nodeRegions ?? {})).toHaveLength(nodes.length);
    expect(new Set(Object.values(day?.nodeRegions ?? {}))).toEqual(new Set(["2223", "5212", "1111", "9111"]));
    expect(day?.regions["2224"]?.level).toBe(3);
    expect(day?.regions["9111"]).toBeUndefined();
    // Every region is on the map, also those without a bulletin.
    const areas = await loadDangerAreas(db, result.version, "2026-12-15");
    expect(areas).toHaveLength(winter.features.length);
    expect(areas?.filter(({ level }) => level !== null)).toHaveLength(7);
  });

  it("stores tomorrow too once it is out, as a new version", async () => {
    const before = (await avalancheMeta(db))?.version ?? 0;
    const tomorrow = {
      ...winter,
      features: winter.features.map((feature) => ({
        ...feature,
        properties: {
          ...feature.properties,
          validTime: { startTime: "2026-12-15T16:00:00Z", endTime: "2026-12-16T16:00:00Z" },
          publicationTime: "2026-12-15T16:00:00Z",
        },
      })),
    };
    const result = await runAvalanche({ withDb, client: fakeSlf(tomorrow), today: "2026-12-15", now: () => T1 });
    expect(result.version).toBe(before + 1);
    expect(result.days.map((day) => day.day)).toEqual(["2026-12-15", "2026-12-16"]);
    expect(await avalancheMeta(db)).toMatchObject({ firstDate: "2026-12-15", lastDate: "2026-12-16" });
  });

  it("stores a region's name in the languages where it is another one, without those SLF doesn't answer in", async () => {
    const inFrench = structuredClone(winter);
    for (const { properties } of inFrench.features) {
      for (const region of properties.regions) {
        region.name = region.regionID === "CH-1111" ? "Préalpes vaudoises" : region.name;
      }
    }
    const slf = fakeSlf();
    const german = slf.bulletin;
    slf.bulletin = vi.fn((activeAt, locale) => {
      if (locale === "it") {
        return Promise.reject(new Error("SLF answered 503"));
      }
      return locale === "fr" ? Promise.resolve(inFrench) : german(activeAt, locale);
    });
    const log = vi.fn();
    const { version } = await runAvalanche({ withDb, client: slf, today: "2026-12-15", now: () => T1, log });
    const regions = (await loadAvalancheDay(db, version, "2026-12-15"))?.regions;
    expect(regions?.["1111"]).toMatchObject({ name: "Waadtländer Voralpen", names: { fr: "Préalpes vaudoises" } });
    expect(regions?.["1111"]?.names).not.toHaveProperty("it");
    expect(regions?.["2224"]).not.toHaveProperty("names");
    expect(log).toHaveBeenCalledWith("No region names in it: Error: SLF answered 503");
  });

  it("stores nothing when SLF has no bulletin for today", async () => {
    const before = await avalancheMeta(db);
    const none: SlfClient = { bulletin: () => Promise.resolve(NONE) };
    await expect(runAvalanche({ withDb, client: none, today: "2026-12-15", now: () => T1 })).rejects.toThrow(
      "no bulletin",
    );
    expect(await avalancheMeta(db)).toEqual(before);
  });
});
