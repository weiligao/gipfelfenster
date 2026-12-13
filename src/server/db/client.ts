import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/** A Drizzle connection to Postgres (Neon), with a way to close it when a job is done. */
export function createDb(url: string, maxConnections = 1) {
  const pool = new Pool({ connectionString: url, max: maxConnections });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

let shared: ReturnType<typeof createDb>["db"] | undefined;

/**
 * The app's connection, shared by the requests a server instance handles. On Vercel,
 * `DATABASE_URL` is Neon's pooled address (set by the Neon integration).
 */
export function appDb() {
  if (!shared) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set");
    }
    shared = createDb(url, 5).db;
  }
  return shared;
}
