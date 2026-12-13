import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/** A Drizzle connection to Postgres (Neon), with a way to close it when a job is done. */
export function createDb(url: string) {
  const pool = new Pool({ connectionString: url, max: 1 });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
