import "server-only";
import { sql } from "drizzle-orm";
import { queryRows, type Db } from "./query";

/** The database's size, for the jobs' summaries: Neon's free plan ends at 1 GB. */
export async function databaseSize(db: Db): Promise<string> {
  const [row] = await queryRows<{ size: string }>(
    db,
    sql`SELECT pg_size_pretty(pg_database_size(current_database())) AS size`,
  );
  return `Database: ${row?.size ?? "size unknown"} of 1 GB.`;
}
