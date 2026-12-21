import "server-only";
import { dataHealth, type DataHealth } from "@/lib/health";
import type { Db } from "./db/query";
import { meta } from "./db/schema";

/** How fresh each job's data is, from one read of `meta` (see `dataHealth`). */
export async function checkDataHealth(db: Db, now: Date): Promise<DataHealth> {
  const rows = await db.select({ key: meta.key, updatedAt: meta.updatedAt }).from(meta);
  return dataHealth(new Map(rows.map((row) => [row.key, row.updatedAt])), now);
}
