import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseViaFerratas } from "@/lib/sources/openstreetmap/via-ferratas";
import { parseRoadNames } from "@/lib/sources/via-ferratas/ferrata";
import diavolo from "@/lib/sources/via-ferratas/fixtures/diavolo.json";
import { NamedPlaces } from "@/lib/tours/named-places";
import { packTours, unpackTours } from "@/lib/tours/pack";
import type { Db } from "@/server/db/query";
import * as schema from "@/server/db/schema";
import { loadTours } from "@/server/tours/load";
import { liveVersions } from "@/server/versions";
import { runFerratasImport } from "./import";

let client: PGlite;
let db: Db;
const NOW = new Date("2027-01-07T03:47:00Z");
const ID = "ae7a4a84-8c34-4475-a8b3-9a39dcc9117b";
const GRADE = {
  label: "K3",
  original: "3-",
  rank: 3,
  from: { url: "https://www.openstreetmap.org/relation/21205975", fetchedAt: NOW.toISOString() },
};

const run = (more: Partial<Parameters<typeof runFerratasImport>[0]> = {}) =>
  runFerratasImport({
    db,
    pieces: diavolo.pieces,
    names: parseRoadNames(diavolo.names),
    osm: parseViaFerratas(diavolo.osm),
    elevationsOf: (places) => Promise.resolve(diavolo.elevations.slice(0, places.length)),
    places: new NamedPlaces([]),
    now: () => NOW,
    ...more,
  });

beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: "drizzle" });
  db = pglite;
}, 60_000);

afterAll(() => client.close());

describe("runFerratasImport", () => {
  it("adds a via ferrata from its foot up, with OpenStreetMap's grade", async () => {
    expect(await run()).toMatchObject({ graded: 1, tours: 1, withStops: 0, filled: 0, ungraded: [] });
    const tours = await loadTours(db, "via_ferrata");
    expect(tours).toMatchObject([
      {
        title: "Via ferrata del Diavolo",
        routeType: "round-trip",
        hasLine: true,
        grade: GRADE,
        ascentM: null,
        highestPointM: Math.round(Math.max(...diavolo.elevations)),
        accessPoints: [{ name: "Start", elevationM: 1400 }],
        sources: [{ source: "via_ferratas" }],
      },
    ]);
    expect(tours[0]?.sources[0].url).toContain("https://map.geo.admin.ch/#/map?lang=de&center=2688");
    expect(unpackTours(packTours("via_ferrata", tours))).toEqual(tours);
    expect((await liveVersions(db)).tours).toBe(NOW.toISOString());
  });

  it("changes nothing when far fewer have a grade than in the last run", async () => {
    await db
      .update(schema.meta)
      .set({ value: { graded: 2 } })
      .where(eq(schema.meta.key, "via_ferratas"));
    await expect(run()).rejects.toThrow("nothing was changed");
    expect(await loadTours(db, "via_ferrata")).toHaveLength(1);
    await db.delete(schema.meta).where(eq(schema.meta.key, "via_ferratas"));
  });

  it("fills the grade of one Camptocamp has instead of adding it, and leaves Camptocamp's own", async () => {
    const [{ geometry } = { geometry: { coordinates: [] } }] = diavolo.pieces;
    const [lon, lat] = geometry.coordinates[0]?.[0] ?? [];
    // Another via ferrata remains to add: a run that adds none fails.
    const elsewhere = {
      geometry: {
        type: "MultiLineString",
        coordinates: [
          [
            [9.5, 46.9],
            [9.501, 46.9],
          ],
        ],
      },
    };
    const other = {
      elements: [
        ...diavolo.osm.elements,
        {
          type: "way",
          id: 5,
          geometry: [
            { lat: 46.9, lon: 9.5 },
            { lat: 46.9, lon: 9.501 },
          ],
          tags: { via_ferrata_scale: "2" },
        },
      ],
    };
    const names = parseRoadNames(diavolo.names);
    const input = {
      pieces: [...diavolo.pieces, elsewhere],
      names: [...names, { id: "other", name: "Klettersteig Pinut", position: { lon: 9.5, lat: 46.9 } }],
      osm: parseViaFerratas(other),
    };
    await db.execute(sql`
      INSERT INTO source_records (source, kind, external_id, version, payload, fetched_at)
      VALUES ('camptocamp', 'route', '7', 1, '{}', now())`);
    await db.execute(sql`
      WITH leg AS (
        INSERT INTO legs (source, external_id, kind, activity, title, lang, url, route_type)
        VALUES ('camptocamp', '7', 'day-tour', 'via_ferrata', 'Teufelsbruecke', 'de',
          'https://www.camptocamp.org/routes/7/de', 'round-trip')
        RETURNING id
      ), node AS (
        INSERT INTO nodes (kind, name, position, source, external_id)
        VALUES ('crag', 'Teufelsbruecke', ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326), 'camptocamp', '8')
        RETURNING id
      ), link AS (
        INSERT INTO leg_links (leg_id, source, kind, external_id, url)
        SELECT id, 'camptocamp', 'route', '7', 'https://www.camptocamp.org/routes/7/de' FROM leg
      )
      INSERT INTO leg_points (leg_id, node_id) SELECT leg.id, node.id FROM leg, node`);

    expect(await run(input)).toMatchObject({ tours: 1, filled: 1, added: ["Klettersteig Pinut"] });
    const byTitle = async () =>
      Object.fromEntries((await loadTours(db, "via_ferrata")).map(({ title, grade }) => [title, grade]));
    expect(await byTitle()).toMatchObject({ Teufelsbruecke: GRADE, "Klettersteig Pinut": { label: "K2" } });

    await db.execute(
      sql`UPDATE legs SET grade_label = 'K5', grade_original = 'K5', grade_rank = 5 WHERE source = 'camptocamp'`,
    );
    expect(await byTitle()).toMatchObject({ Teufelsbruecke: { label: "K5", original: "K5", rank: 5 } });
    expect(await run(input)).toMatchObject({ filled: 0 });
    const records = await db.select().from(schema.sourceRecords).where(eq(schema.sourceRecords.kind, "grade"));
    expect(records.map(({ externalId }) => externalId)).toEqual(["via_ferratas/other"]);
    expect(records.map(({ externalId }) => externalId)).not.toContain(`via_ferratas/${ID}`);
  });
});
