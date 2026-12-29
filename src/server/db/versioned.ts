import "server-only";
import { eq, lt } from "drizzle-orm";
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
  "travel" | "weather" | "avalanche" | "snow" | "reports" | "closures" | "firing" | "wildlife" | "links";

/** What `meta.<key>` holds; null before the job's first run. */
export async function readVersion<M extends VersionMeta>(db: Db, key: VersionedKey): Promise<M | null> {
  const rows = await db.select({ value: meta.value }).from(meta).where(eq(meta.key, key));
  return (rows[0]?.value as M | undefined) ?? null;
}

/**
 * Stores a run's rows (`write`) under a new version and switches to it in one transaction,
 * then removes the rows whose last version is before the previous one: readers see either the
 * old run or the new one, never a mix. The previous version stays until the next run, because
 * the page caches the live version number for 5 minutes (`src/server/search.ts`) and keeps
 * reading it.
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
  return db.transaction(async (tx) => {
    const version = ((await readVersion(tx, key))?.version ?? 0) + 1;
    await write(tx, version);
    await setMeta(tx, key, { version, computedAt: now.toISOString(), ...covered }, now);
    await tx.delete(table).where(lt(lastVersion, version - 1));
    return version;
  });
}
