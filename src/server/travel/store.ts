import "server-only";
import { sql } from "drizzle-orm";
import type { Journey } from "@/lib/travel/profile";
import { decodeTravelRow } from "@/lib/travel/rows";
import { setMeta } from "@/server/catalogue/store";
import { queryRows, type Db } from "@/server/db/query";
import { meta, travelRows } from "@/server/db/schema";

/** What `meta.travel` holds: the version of `travel_rows` in use and what it covers. */
export interface TravelMeta {
  version: number;
  computedAt: string;
  /** First and last date computed, YYYY-MM-DD. */
  firstDate: string;
  lastDate: string;
}

export interface TravelRowRecord {
  origin: string;
  serviceDate: string;
  direction: "out" | "back";
  data: Uint8Array;
}

/** Swiss stop numbers of every stop where a tour starts or ends. */
export async function trailheadStops(db: Db): Promise<string[]> {
  const rows = await queryRows<{ stop_id: string }>(
    db,
    sql`SELECT DISTINCT n.stop_id FROM leg_access_points lap JOIN nodes n ON n.id = lap.node_id WHERE n.stop_id IS NOT NULL`,
  );
  return rows.map((row) => row.stop_id);
}

export async function travelMeta(db: Db): Promise<TravelMeta | null> {
  const rows = await db
    .select({ value: meta.value })
    .from(meta)
    .where(sql`${meta.key} = 'travel'`);
  return (rows[0]?.value as TravelMeta | undefined) ?? null;
}

/**
 * Stores a night's rows under a new version and switches to it in one transaction, then
 * removes older versions: readers see either the old night or the new one, never a mix.
 */
export async function saveTravelRows(
  db: Db,
  rows: readonly TravelRowRecord[],
  covered: Pick<TravelMeta, "firstDate" | "lastDate">,
  now: Date,
): Promise<number> {
  return db.transaction(async (tx) => {
    const version = ((await travelMeta(tx))?.version ?? 0) + 1;
    for (const row of rows) {
      await tx.insert(travelRows).values({ ...row, version });
    }
    const value: TravelMeta = { version, computedAt: now.toISOString(), ...covered };
    await setMeta(tx, "travel", value, now);
    await tx.delete(travelRows).where(sql`${travelRows.version} <> ${version}`);
    return version;
  });
}

/** One row's journeys as plain arrays, so they can be cached as JSON. */
export type TravelEntries = [stop: string, journeys: Journey[]][];

/**
 * The journeys from `origin` to every trailhead stop and back on `date` (YYYY-MM-DD),
 * in `version`; null when that version has no rows for the date.
 */
export async function loadTravelDay(
  db: Db,
  version: number,
  origin: string,
  date: string,
): Promise<{ out: TravelEntries; back: TravelEntries } | null> {
  const rows = await db
    .select({ direction: travelRows.direction, data: travelRows.data })
    .from(travelRows)
    .where(
      sql`${travelRows.version} = ${version} AND ${travelRows.origin} = ${origin} AND ${travelRows.serviceDate} = ${date}`,
    );
  const entries = (direction: "out" | "back") => {
    const row = rows.find((candidate) => candidate.direction === direction);
    return row ? [...decodeTravelRow(row.data)] : null;
  };
  const out = entries("out");
  const back = entries("back");
  return out && back ? { out, back } : null;
}
