/**
 * Prepares the database for the browser tests: applies the migrations and loads the
 * sample catalogue (`src/server/catalogue/sample.ts`). It replaces the catalogue, so it
 * only runs against a database on this machine: `E2E_DATABASE_URL`, e.g. the PostGIS
 * container of the CI job. Run with `npm run e2e:db`.
 */
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { swissDate } from "@/lib/tour-search";
import { seedSample } from "@/server/catalogue/sample";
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
    await seedSample(db, new Date("2026-12-14T03:00:00Z"), swissDate(new Date()));
    process.stdout.write("Sample catalogue loaded.\n");
  } finally {
    await close();
  }
}

void main(url);
