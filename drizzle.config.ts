import { defineConfig } from "drizzle-kit";

/**
 * Drizzle Kit: `npm run db:generate` writes a migration for a schema change (no database
 * needed); `npm run db:migrate` applies the migrations to `DATABASE_URL`. Production is
 * migrated only by GitHub Actions (release.yml), never by hand or with `drizzle-kit push`.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
