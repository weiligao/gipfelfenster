/**
 * `npm run dev:sample`: the dev server on an in-memory database with the sample catalogue
 * (`src/server/catalogue/sample.ts`), the same one the browser tests use. Nothing to set up,
 * no secrets; the data is gone when it stops. For real data, use a PR's preview deployment.
 */
import { spawn } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { postgis } from "@electric-sql/pglite-postgis";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { swissDate } from "@/lib/tour-search";
import { seedSample } from "@/server/catalogue/sample";
import * as schema from "@/server/db/schema";

const PORT = 54329;

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main() {
  const client = await PGlite.create({ extensions: { postgis, pg_trgm } });
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  await seedSample(db, new Date("2026-12-14T03:00:00Z"), swissDate(new Date()));

  const server = new PGLiteSocketServer({ db: client, port: PORT, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  process.stdout.write(`Sample catalogue on 127.0.0.1:${PORT}.\n`);

  // The react-server condition is only for this script (server-only imports); Next sets its own.
  const { NODE_OPTIONS: _, ...env } = process.env;
  const next = spawn("npx", ["next", "dev"], {
    stdio: "inherit",
    env: { ...env, DATABASE_URL: `postgres://postgres@127.0.0.1:${PORT}/postgres` },
  });
  const stop = async (code: number) => {
    await server.stop();
    await client.close();
    process.exit(code);
  };
  next.on("exit", (code) => void stop(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => next.kill(signal));
  }
}

void main();
