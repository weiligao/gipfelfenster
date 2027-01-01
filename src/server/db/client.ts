import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { Db } from "./query";
import * as schema from "./schema";

/** A Drizzle connection to Postgres (Neon), with a way to close it when a job is done. */
export function createDb(url: string, maxConnections = 1) {
  const pool = new Pool({ connectionString: url, max: maxConnections });
  // An idle connection that drops (Neon suspends an idle compute after 5 minutes) is reported
  // here; without a listener Node treats it as an uncaught error and the process exits. The
  // pool has already discarded that connection, and the next query opens a new one.
  pool.on("error", (err) => {
    // eslint-disable-next-line no-console -- the one place a dropped connection is logged.
    console.error(`Idle database connection failed: ${err.message}`);
  });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/**
 * Runs `step` on a database connection that is open only while it runs. The pipelines read,
 * then compute or fetch for minutes, then save: holding one connection across that idle
 * stretch fails, because Neon suspends an idle compute after 5 minutes and drops it.
 */
export type WithDb = <T>(step: (db: Db) => Promise<T>) => Promise<T>;

/** A fresh connection for each step, closed when the step is done. */
export function connectionPerStep(url: string): WithDb {
  return async (step) => {
    const { db, close } = createDb(url);
    try {
      return await step(db);
    } finally {
      await close();
    }
  };
}

let shared: ReturnType<typeof createDb>["db"] | undefined;

/**
 * The app's connection, shared by the requests a server instance handles. On Vercel,
 * `DATABASE_URL` is Neon's pooled address with a user that can only read.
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
