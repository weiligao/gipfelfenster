import "server-only";
import { sql } from "drizzle-orm";
import type { AvalancheDay } from "@/lib/avalanche/bulletin";
import { setMeta } from "@/server/db/meta";
import type { Db } from "@/server/db/query";
import { avalancheDays, meta } from "@/server/db/schema";

/** What `meta.avalanche` holds: the version of `avalanche_days` in use and what it covers. */
export interface AvalancheMeta {
  version: number;
  computedAt: string;
  /** First and last day with a bulletin, YYYY-MM-DD. */
  firstDate: string;
  lastDate: string;
}

export interface AvalancheDayRecord {
  day: string;
  data: AvalancheDay;
}

export async function avalancheMeta(db: Db): Promise<AvalancheMeta | null> {
  const rows = await db
    .select({ value: meta.value })
    .from(meta)
    .where(sql`${meta.key} = 'avalanche'`);
  return (rows[0]?.value as AvalancheMeta | undefined) ?? null;
}

/**
 * Stores a run's days under a new version and switches to it in one transaction, then removes
 * the versions before the previous one, as `saveWeatherDays` (src/server/weather/store.ts) does.
 */
export async function saveAvalancheDays(db: Db, days: readonly AvalancheDayRecord[], now: Date): Promise<number> {
  const dates = days.map((day) => day.day).sort();
  const [firstDate] = dates;
  const lastDate = dates.at(-1);
  if (firstDate === undefined || lastDate === undefined) {
    throw new Error("No bulletin to store.");
  }
  return db.transaction(async (tx) => {
    const version = ((await avalancheMeta(tx))?.version ?? 0) + 1;
    for (const day of days) {
      await tx.insert(avalancheDays).values({ ...day, version });
    }
    const value: AvalancheMeta = { version, computedAt: now.toISOString(), firstDate, lastDate };
    await setMeta(tx, "avalanche", value, now);
    await tx.delete(avalancheDays).where(sql`${avalancheDays.version} < ${version - 1}`);
    return version;
  });
}

/** One day's bulletin of a version; null when that day has none. */
export async function loadAvalancheDay(db: Db, version: number, day: string): Promise<AvalancheDay | null> {
  const rows = await db
    .select({ data: avalancheDays.data })
    .from(avalancheDays)
    .where(sql`${avalancheDays.version} = ${version} AND ${avalancheDays.day} = ${day}`);
  return rows[0]?.data ?? null;
}
