import "server-only";
import type { Db } from "./query";
import { meta } from "./schema";

/** Sets a fact about the data, e.g. when the tours or the travel times were last written. */
export async function setMeta(db: Db, key: string, value: unknown, now: Date): Promise<void> {
  await db
    .insert(meta)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: meta.key, set: { value, updatedAt: now } });
}
