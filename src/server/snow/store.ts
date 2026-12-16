import "server-only";
import { sql } from "drizzle-orm";
import type { MeasuredSnow } from "@/lib/snow/stations";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { meta, snowMeasurements } from "@/server/db/schema";

/** What `meta.snow` holds: the version of `snow_measurements` in use. */
export interface SnowMeta {
  version: number;
  computedAt: string;
}

export async function snowMeta(db: Db): Promise<SnowMeta | null> {
  const rows = await db
    .select({ value: meta.value })
    .from(meta)
    .where(sql`${meta.key} = 'snow'`);
  return (rows[0]?.value as SnowMeta | undefined) ?? null;
}

/**
 * Stores a run's measurements under a new version and switches to it in one transaction, then
 * removes the versions before the previous one, as `saveAvalancheDays` (src/server/avalanche/store.ts) does.
 */
export async function saveMeasuredSnow(db: Db, data: MeasuredSnow, now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const version = ((await snowMeta(tx))?.version ?? 0) + 1;
    await tx.insert(snowMeasurements).values({ version, data });
    const value: SnowMeta = { version, computedAt: now.toISOString() };
    await setMeta(tx, "snow", value, now);
    await tx.delete(snowMeasurements).where(sql`${snowMeasurements.version} < ${version - 1}`);
    return version;
  });
}

export async function loadMeasuredSnow(db: Db, version: number): Promise<MeasuredSnow | null> {
  const rows = await db
    .select({ data: snowMeasurements.data })
    .from(snowMeasurements)
    .where(sql`${snowMeasurements.version} = ${version}`);
  return rows[0]?.data ?? null;
}
