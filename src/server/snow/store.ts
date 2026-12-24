import "server-only";
import { sql } from "drizzle-orm";
import type { MeasuredSnow } from "@/lib/snow/stations";
import type { Db } from "@/server/db/query";
import { snowMeasurements } from "@/server/db/schema";
import { readVersion, saveVersion, type VersionMeta } from "@/server/db/versioned";

/** What `meta.snow` holds: the version of `snow_measurements` in use. */
export type SnowMeta = VersionMeta;

export function snowMeta(db: Db): Promise<SnowMeta | null> {
  return readVersion(db, "snow");
}

/** Stores a run's measurements as the new live version. */
export async function saveMeasuredSnow(db: Db, data: MeasuredSnow, now: Date): Promise<number> {
  return saveVersion(
    db,
    { key: "snow", table: snowMeasurements, lastVersion: snowMeasurements.version, covered: {}, now },
    async (tx, version) => {
      await tx.insert(snowMeasurements).values({ version, data });
    },
  );
}

export async function loadMeasuredSnow(db: Db, version: number): Promise<MeasuredSnow | null> {
  const rows = await db
    .select({ data: snowMeasurements.data })
    .from(snowMeasurements)
    .where(sql`${snowMeasurements.version} = ${version}`);
  return rows[0]?.data ?? null;
}
