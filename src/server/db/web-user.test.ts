import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// What the website could do to the database at worst, with any query. That it can read enough is seen in the browser
// tests, whose server uses this user.

let client: PGlite;
beforeAll(async () => {
  client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  await client.exec("CREATE TABLE added_later (id integer)");
}, 60_000);
afterAll(() => client.close());

/** The tables in `public` with any of these rights for the website's user. */
async function tablesWith(...rights: string[]): Promise<string[]> {
  const { rows } = await client.query<{ relname: string }>(
    `SELECT relname FROM pg_class
     WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p', 'v', 'm')
       AND has_table_privilege('gipfelfenster_web', oid, $1) ORDER BY relname`,
    [rights.join(", ")],
  );
  return rows.map(({ relname }) => relname);
}

describe("the website's database user", () => {
  it("reads every table, also one added later", async () => {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    expect(rows.length).toBeGreaterThan(10);
    expect(await tablesWith("SELECT")).toEqual(expect.arrayContaining(rows.map(({ tablename }) => tablename)));
    expect(await tablesWith("SELECT")).toContain("added_later");
  });

  it("changes nothing", async () => {
    expect(await tablesWith("INSERT", "UPDATE", "DELETE", "TRUNCATE", "TRIGGER", "REFERENCES")).toEqual([]);
    await client.exec("SET ROLE gipfelfenster_web");
    for (const query of ["DELETE FROM legs", "UPDATE meta SET key = key", "CREATE TABLE mine ()", "DROP TABLE meta"]) {
      await expect(client.exec(query), query).rejects.toMatchObject({ code: "42501" });
    }
    await client.exec("RESET ROLE");
  });
});
