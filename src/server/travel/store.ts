import "server-only";
import { and, sql } from "drizzle-orm";
import { STOP_AT_M } from "@/lib/tours/named-places";
import type { TourActivity } from "@/lib/tours/tour";
import { queryRows, type Db } from "@/server/db/query";
import { stops, travelRows } from "@/server/db/schema";
import { readVersion, saveVersion, type DatedVersionMeta } from "@/server/db/versioned";

/** What `meta.travel` holds: the version of `travel_rows` in use and what it covers. */
export type TravelMeta = DatedVersionMeta;

export interface TravelRowRecord {
  origin: string;
  serviceDate: string;
  /**
   * To the trailheads, and back from them and the stops on the way; the legs between the stops of a hub's catchment and the hub;
   * the day's catchments (`./catchments.ts`), under `CATCHMENTS_ORIGIN`. "bike-…": the same with a bike, for the
   * stops of tours with one (`src/lib/travel/bike-rows.ts`).
   */
  direction: (typeof travelRows.direction.enumValues)[number];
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

const sqlList = (values: readonly string[]) =>
  sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );

/** Swiss stop numbers of every stop where a tour of one of these types starts or ends, with those to try next. */
export async function trailheadStops(db: Db, activities: readonly TourActivity[]): Promise<string[]> {
  const rows = await queryRows<{ stop_id: string }>(
    db,
    sql`SELECT DISTINCT unnest(n.stop_id || n.next_stop_ids) AS stop_id FROM leg_access_points lap
        JOIN nodes n ON n.id = lap.node_id JOIN legs l ON l.id = lap.leg_id
        WHERE n.stop_id IS NOT NULL AND l.activity IN (${sqlList(activities)})`,
  );
  return rows.map((row) => row.stop_id);
}

/** Swiss stop numbers of the stops right at the other waypoints of those tours, for the way home from there. */
export async function waypointStops(db: Db, activities: readonly TourActivity[]): Promise<string[]> {
  const rows = await queryRows<{ stop_id: string }>(
    db,
    sql`SELECT DISTINCT n.stop_id FROM leg_points lp
        JOIN nodes n ON n.id = lp.node_id JOIN legs l ON l.id = lp.leg_id
        WHERE n.stop_id IS NOT NULL AND n.stop_distance_m <= ${STOP_AT_M}::int AND l.activity IN (${sqlList(activities)})`,
  );
  return rows.map((row) => row.stop_id);
}

export function travelMeta(db: Db): Promise<TravelMeta | null> {
  return readVersion(db, "travel");
}

/**
 * Stores a night's rows as the new live version. The `reused` days' rows of the live version
 * join the new version too, without being written again.
 */
export async function saveTravelRows(
  db: Db,
  rows: readonly TravelRowRecord[],
  covered: Pick<TravelMeta, "firstDate" | "lastDate">,
  now: Date,
  reused: readonly ReusedDay[] = [],
): Promise<number> {
  return saveVersion(
    db,
    { key: "travel", table: travelRows, lastVersion: travelRows.lastVersion, covered, now },
    async (tx, version) => {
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
    },
  );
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
      sql`${travelRows.version} <= ${version} AND ${travelRows.lastVersion} >= ${version} AND ${travelRows.origin} = ${origin} AND ${travelRows.serviceDate} = ${date} AND ${travelRows.direction} IN (${sqlList(directions)})`,
    );
  const found = new Map(rows.map((row) => [row.direction, Buffer.from(row.data).toString("base64")]));
  const entries = directions.map((direction) => [direction, found.get(direction)] as const);
  return entries.every(([, data]) => data !== undefined) ? (Object.fromEntries(entries) as Record<D, string>) : null;
}

/** An origin's journeys to the trailheads, and back from them and the stops on the way (decode with `decodeTravelRow`). */
export function loadTravelDay(db: Db, version: number, origin: string, date: string) {
  return loadRows(db, version, origin, date, ["out", "back"] as const);
}

/** A hub's legs to and from the stops of its catchment (decode with `decodeTravelRow`). */
export function loadHubLegs(db: Db, version: number, hub: string, date: string) {
  return loadRows(db, version, hub, date, ["to-hub", "from-hub"] as const);
}

/** The same with a bike: those rows refer to the ones without (decode with `decodeBikeRow`). */
export function loadBikeTravelDay(db: Db, version: number, origin: string, date: string) {
  return loadRows(db, version, origin, date, ["out", "back", "bike-out", "bike-back"] as const);
}

export function loadBikeHubLegs(db: Db, version: number, hub: string, date: string) {
  return loadRows(db, version, hub, date, ["to-hub", "from-hub", "bike-to-hub", "bike-from-hub"] as const);
}

/** The day's catchments (decode with `decodeCatchments`). */
export async function loadCatchments(db: Db, version: number, date: string): Promise<string | null> {
  return (await loadRows(db, version, CATCHMENTS_ORIGIN, date, ["catchments"] as const))?.catchments ?? null;
}

/**
 * The number and name of every Swiss stop with a timetable, from the stops of the last import: about 25,000, under
 * 1 MB, read whole so that a stop number in a URL never costs a query of its own.
 */
export async function loadStopNames(db: Db): Promise<[id: string, name: string][]> {
  const rows = await db
    .select({ id: stops.id, name: stops.name })
    .from(stops)
    .where(and(stops.hasTimetable, sql`${stops.id} LIKE '85%'`));
  return rows.map((row) => [row.id, row.name]);
}
