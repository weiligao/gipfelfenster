import "server-only";
import { sql } from "drizzle-orm";
import type { AvalancheDay } from "@/lib/avalanche/bulletin";
import type { Db } from "@/server/db/query";
import { avalancheDays } from "@/server/db/schema";
import { readVersion, saveVersion, type DatedVersionMeta } from "@/server/db/versioned";

/** What `meta.avalanche` holds: the version of `avalanche_days` in use and what it covers. */
export type AvalancheMeta = DatedVersionMeta;

export interface AvalancheDayRecord {
  day: string;
  data: AvalancheDay;
}

export function avalancheMeta(db: Db): Promise<AvalancheMeta | null> {
  return readVersion(db, "avalanche");
}

/** Stores a run's days as the new live version. */
export async function saveAvalancheDays(db: Db, days: readonly AvalancheDayRecord[], now: Date): Promise<number> {
  const dates = days.map((day) => day.day).sort();
  const [firstDate] = dates;
  const lastDate = dates.at(-1);
  if (firstDate === undefined || lastDate === undefined) {
    throw new Error("No bulletin to store.");
  }
  const covered = { firstDate, lastDate };
  return saveVersion(
    db,
    { key: "avalanche", table: avalancheDays, lastVersion: avalancheDays.version, covered, now },
    async (tx, version) => {
      for (const day of days) {
        await tx.insert(avalancheDays).values({ ...day, version });
      }
    },
  );
}

/** One day's bulletin of a version; null when that day has none. */
export async function loadAvalancheDay(db: Db, version: number, day: string): Promise<AvalancheDay | null> {
  const rows = await db
    .select({ data: avalancheDays.data })
    .from(avalancheDays)
    .where(sql`${avalancheDays.version} = ${version} AND ${avalancheDays.day} = ${day}`);
  return rows[0]?.data ?? null;
}
