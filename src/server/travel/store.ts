import "server-only";
import { sql } from "drizzle-orm";
import type { TourActivity } from "@/lib/tours/tour";
import { setMeta } from "@/server/db/meta";
import { queryRows, type Db } from "@/server/db/query";
import { meta, stops, travelRows } from "@/server/db/schema";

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
  /**
   * To and from the trailheads; the legs between the stops of a hub's catchment and the hub;
   * the day's catchments (`./catchments.ts`), under `CATCHMENTS_ORIGIN`.
   */
  direction: "out" | "back" | "to-hub" | "from-hub" | "catchments";
  data: Uint8Array;
  /** See `src/server/travel/inputs.ts`; without one, the row is never reused. */
  inputHash?: string;
}

/** The origin of the one row per day that lists every stop's hubs: it belongs to no origin. */
export const CATCHMENTS_ORIGIN = "";

/** Rows per insert: a few MB per statement at most (a leg row is ~50 kB, a trailhead row less). */
const INSERT_BATCH = 50;

/** An origin's day whose rows in the live version also serve the new one. */
export interface ReusedDay {
  origin: string;
  serviceDate: string;
}

/** The input hash per origin and date (`origin|YYYY-MM-DD`) of the rows valid in `version`. */
export async function inputHashes(db: Db, version: number): Promise<Map<string, string>> {
  const rows = await db
    .select({ origin: travelRows.origin, serviceDate: travelRows.serviceDate, inputHash: travelRows.inputHash })
    .from(travelRows)
    .where(
      sql`${travelRows.direction} = 'out' AND ${travelRows.version} <= ${version} AND ${travelRows.lastVersion} >= ${version} AND ${travelRows.inputHash} IS NOT NULL`,
    );
  return new Map(rows.map((row) => [`${row.origin}|${row.serviceDate}`, row.inputHash ?? ""]));
}

/** Swiss stop numbers of every stop where a tour of one of these types starts or ends. */
export async function trailheadStops(db: Db, activities: readonly TourActivity[]): Promise<string[]> {
  const types = sql.join(
    activities.map((activity) => sql`${activity}`),
    sql`, `,
  );
  const rows = await queryRows<{ stop_id: string }>(
    db,
    sql`SELECT DISTINCT n.stop_id FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id JOIN legs l ON l.id = lap.leg_id
        WHERE n.stop_id IS NOT NULL AND l.activity IN (${types})`,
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
 * removes the rows no longer valid for the new version or the previous one: readers see
 * either the old night or the new one, never a mix. The previous night stays until the next
 * run, because the page caches the live version number for 5 minutes (`src/server/search.ts`)
 * and keeps reading it. The `reused` days' rows of the live version join the new version too,
 * without being written again.
 */
export async function saveTravelRows(
  db: Db,
  rows: readonly TravelRowRecord[],
  covered: Pick<TravelMeta, "firstDate" | "lastDate">,
  now: Date,
  reused: readonly ReusedDay[] = [],
): Promise<number> {
  return db.transaction(async (tx) => {
    const version = ((await travelMeta(tx))?.version ?? 0) + 1;
    if (reused.length > 0) {
      const days = sql.join(
        reused.map((day) => sql`(${day.origin}, ${day.serviceDate}::date)`),
        sql`, `,
      );
      await tx
        .update(travelRows)
        .set({ lastVersion: version })
        .where(
          sql`${travelRows.lastVersion} = ${version - 1} AND (${travelRows.origin}, ${travelRows.serviceDate}) IN (${days})`,
        );
    }
    // Many rows per statement: with 60 hubs a night writes thousands, one round trip each would take minutes.
    for (let i = 0; i < rows.length; i += INSERT_BATCH) {
      await tx
        .insert(travelRows)
        .values(rows.slice(i, i + INSERT_BATCH).map((row) => ({ ...row, version, lastVersion: version })));
    }
    const value: TravelMeta = { version, computedAt: now.toISOString(), ...covered };
    await setMeta(tx, "travel", value, now);
    await tx.delete(travelRows).where(sql`${travelRows.lastVersion} < ${version - 1}`);
    return version;
  });
}

type Direction = TravelRowRecord["direction"];

/**
 * The stored rows of `origin` on `date` (YYYY-MM-DD) in `version`, base64-encoded so they
 * can be cached as JSON at their binary size; null unless every one of `directions` exists.
 */
async function loadRows<D extends Direction>(
  db: Db,
  version: number,
  origin: string,
  date: string,
  directions: readonly D[],
): Promise<Record<D, string> | null> {
  const rows = await db
    .select({ direction: travelRows.direction, data: travelRows.data })
    .from(travelRows)
    .where(
      sql`${travelRows.version} <= ${version} AND ${travelRows.lastVersion} >= ${version} AND ${travelRows.origin} = ${origin} AND ${travelRows.serviceDate} = ${date}`,
    );
  const found = new Map(rows.map((row) => [row.direction, Buffer.from(row.data).toString("base64")]));
  const entries = directions.map((direction) => [direction, found.get(direction)] as const);
  return entries.every(([, data]) => data !== undefined) ? (Object.fromEntries(entries) as Record<D, string>) : null;
}

/** An origin's journeys to and from the trailheads (decode with `decodeTravelRow`). */
export function loadTravelDay(db: Db, version: number, origin: string, date: string) {
  return loadRows(db, version, origin, date, ["out", "back"] as const);
}

/** A hub's legs to and from the stops of its catchment (decode with `decodeTravelRow`). */
export function loadHubLegs(db: Db, version: number, hub: string, date: string) {
  return loadRows(db, version, hub, date, ["to-hub", "from-hub"] as const);
}

/** The day's catchments (decode with `decodeCatchments`). */
export async function loadCatchments(db: Db, version: number, date: string): Promise<string | null> {
  return (await loadRows(db, version, CATCHMENTS_ORIGIN, date, ["catchments"] as const))?.catchments ?? null;
}

/**
 * Every Swiss stop's number and name, from the stops of the last import: about 25,000, under
 * 1 MB, read whole so that a stop number in a URL never costs a query of its own.
 */
export async function loadStopNames(db: Db): Promise<[id: string, name: string][]> {
  const rows = await db
    .select({ id: stops.id, name: stops.name })
    .from(stops)
    .where(sql`${stops.id} LIKE '85%'`);
  return rows.map((row) => [row.id, row.name]);
}
