import "server-only";
import { sql } from "drizzle-orm";

/** Helpers for bulk writes with Drizzle. */

/** Rows per INSERT, well below Postgres's limit of 65,535 parameters per statement. */
const CHUNK = 500;

export function chunks<T>(items: readonly T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

/** A WGS84 point (SRID 4326) for a `geometry(Point, 4326)` column. */
export const point = (lon: number, lat: number) => sql`ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)`;

/** The value an upsert tried to insert into `column`, for `onConflictDoUpdate`. */
export const excluded = (column: string) => sql.raw(`excluded."${column}"`);
