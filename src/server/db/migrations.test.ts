import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { queryRows } from "./query";
import * as schema from "./schema";

// Migrations that move data, run against a database that has data from before them, as on
// production: the committed migrations up to the one before, some rows, then the rest.

let client: PGlite;
let folder: string;

/** A copy of the migrations whose journal ends before `tag`. */
async function migrationsBefore(tag: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "migrations-"));
  await cp("drizzle", dir, { recursive: true });
  const path = join(dir, "meta", "_journal.json");
  const journal = JSON.parse(await readFile(path, "utf8")) as { entries: { tag: string }[] };
  const index = journal.entries.findIndex((entry) => entry.tag === tag);
  expect(index).toBeGreaterThan(0);
  await writeFile(path, JSON.stringify({ ...journal, entries: journal.entries.slice(0, index) }));
  return dir;
}

beforeEach(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
}, 60_000);

afterEach(async () => {
  await client.close();
  await rm(folder, { recursive: true, force: true });
});

describe("0012_leg-links", () => {
  it("links every existing leg to its Camptocamp route", async () => {
    const db = drizzle(client, { schema });
    folder = await migrationsBefore("0012_leg-links");
    await migrate(db, { migrationsFolder: folder });
    await db.execute(sql`
      INSERT INTO legs (source, external_id, kind, activity, title, lang, url, route_type)
      VALUES ('camptocamp', '48889', 'day-tour', 'skitouring', 'A', 'de', 'https://www.camptocamp.org/routes/48889/de', 'round-trip'),
        ('camptocamp', '48889', 'day-tour', 'snowshoeing', 'A', 'de', 'https://www.camptocamp.org/routes/48889/de', 'round-trip')`);

    await migrate(db, { migrationsFolder: "drizzle" });

    const links = await queryRows<{ activity: string; source: string; kind: string; external_id: string; url: string }>(
      db,
      sql`SELECT l.activity, ll.source, ll.kind, ll.external_id, ll.url
          FROM leg_links ll JOIN legs l ON l.id = ll.leg_id ORDER BY l.activity`,
    );
    expect(links).toEqual(
      ["skitouring", "snowshoeing"].map((activity) => ({
        activity,
        source: "camptocamp",
        kind: "route",
        external_id: "48889",
        url: "https://www.camptocamp.org/routes/48889/de",
      })),
    );
  }, 60_000);
});

describe("0043_single-grades", () => {
  it("gives a tour with a double grade the easier one, and makes the page read the tours anew", async () => {
    const db = drizzle(client, { schema });
    folder = await migrationsBefore("0043_single-grades");
    await migrate(db, { migrationsFolder: folder });
    const grades: [string, number][] = [
      ["T2–T3", 2.5],
      ["WT1–WT2", 1.5],
      ["S4–S5", 5],
      ["T3", 3],
    ];
    for (const [label, rank] of grades) {
      await db.execute(sql`
        INSERT INTO legs (source, external_id, kind, activity, title, lang, url, route_type, grade_label, grade_rank)
        VALUES ('wanderland', ${label}, 'day-tour', 'hiking', 'A', 'de', 'https://example.org', 'traverse', ${label}, ${rank})`);
    }
    await db.execute(
      sql`INSERT INTO meta (key, value, updated_at) VALUES ('tours', '{}', '2026-12-28T03:00:00Z'), ('snow', '{}', '2026-12-28T03:00:00Z')`,
    );

    await migrate(db, { migrationsFolder: "drizzle" });

    expect(await queryRows(db, sql`SELECT grade_label, grade_rank FROM legs ORDER BY id`)).toEqual([
      { grade_label: "T2", grade_rank: 2 },
      { grade_label: "WT1", grade_rank: 1 },
      { grade_label: "S4", grade_rank: 5 },
      { grade_label: "T3", grade_rank: 3 },
    ]);
    const changed = await queryRows(db, sql`SELECT key FROM meta WHERE updated_at <> '2026-12-28T03:00:00Z'`);
    expect(changed).toEqual([{ key: "tours" }]);
  }, 60_000);
});
