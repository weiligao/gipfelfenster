/**
 * Prepares the database for the browser tests: applies the migrations and loads the
 * sample tours (`src/server/tours/sample.ts`), with 19 copies of the hike, so the hikes fill
 * two pages (`e2e/home.spec.ts`, "Mehr anzeigen"). It replaces the tours, so it
 * only runs against a database on this machine: `E2E_DATABASE_URL`, e.g. the PostGIS
 * container of the CI job. The app then signs in as on production, with the user that can only
 * read (`playwright.config.ts`). Run with `npm run e2e:db`.
 */
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { seedLocalSample } from "@/server/tours/sample";
import { createDb } from "@/server/db/client";

const url = process.env.E2E_DATABASE_URL;
if (!url) {
  throw new Error("E2E_DATABASE_URL is not set");
}
const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  throw new Error(`E2E_DATABASE_URL must point to this machine, not ${host}`);
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(url: string) {
  const { db, close } = createDb(url);
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    await seedLocalSample(db);
    await db.execute(sql`ALTER ROLE gipfelfenster_web LOGIN PASSWORD 'e2e'`);
    process.stdout.write("Sample tours loaded.\n");
  } finally {
    await close();
  }
}

void main(url);
