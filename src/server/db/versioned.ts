import "server-only";
import { eq, lt, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { setMeta } from "./meta";
import type { Db } from "./query";
import { meta } from "./schema";

/**
 * Data a job replaces as a whole: each run writes its rows under a new version, and
 * `meta.<key>` names the version in use.
 */
export interface VersionMeta {
  version: number;
  computedAt: string;
}

/** The same for data per day: what the version covers. */
export interface DatedVersionMeta extends VersionMeta {
  /** First and last date covered, YYYY-MM-DD. */
  firstDate: string;
  lastDate: string;
}

export type VersionedKey =
  | "travel"
  | "weather"
  | "avalanche"
  | "snow"
  | "reports"
  | "closures"
  | "firing"
  | "wildlife"
  | "links"
  | "huts_abroad";

/** What `meta.<key>` holds; null before the job's first run. */
export async function readVersion<M extends VersionMeta>(db: Db, key: VersionedKey): Promise<M | null> {
  const rows = await db.select({ value: meta.value }).from(meta).where(eq(meta.key, key));
  return (rows[0]?.value as M | undefined) ?? null;
}

/**
 * Stores a run's rows (`write`) under a new version and switches to it in one transaction:
 * readers see either the old run or the new one, never a mix. The version it replaces stays
 * until the next run, because the page caches the live version number for 5 minutes
 * (`src/server/search.ts`) and keeps reading it.
 *
 * Rows only older versions read are removed first and vacuumed, so the new ones take their
 * space: the table then never needs room for three versions, only two.
 */
export async function saveVersion<Covered extends object>(
  db: Db,
  {
    key,
    table,
    lastVersion,
    covered,
    now,
  }: {
    key: VersionedKey;
    table: PgTable;
    /** The table's column with the last version a row belongs to. */
    lastVersion: PgColumn;
    /** What `meta.<key>` says beside the version, e.g. the dates covered. */
    covered: Covered;
    now: Date;
  },
  write: (tx: Db, version: number) => Promise<void>,
): Promise<number> {
  const live = (await readVersion(db, key))?.version ?? 0;
  await db.delete(table).where(lt(lastVersion, live));
  // Autovacuum may only come after the write. VACUUM can't run in a transaction.
  await db.execute(sql`VACUUM ${table}`);
  return db.transaction(async (tx) => {
    const version = live + 1;
    await write(tx, version);
    await setMeta(tx, key, { version, computedAt: now.toISOString(), ...covered }, now);
    return version;
  });
}
