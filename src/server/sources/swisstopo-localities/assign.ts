import "server-only";
import { sql } from "drizzle-orm";
import { forecastPlace } from "@/lib/sources/meteoswiss/forecast-page";
import { nearestLocality, type Locality } from "@/lib/sources/swisstopo-localities/localities";
import { queryRows, type Db } from "@/server/db/query";
import type { ForecastPageCheck } from "@/server/sources/meteoswiss/forecast-page";

/**
 * Gives each access point its nearest locality and MeteoSwiss local forecast page, for the
 * link in the weather details. A page is checked when it is new to the access point, not
 * checked yet, or last checked more than `RECHECK_DAYS` ago; each place once per run.
 */

const RECHECK_DAYS = 180;
/** Rows per UPDATE. */
const CHUNK = 500;

interface Row {
  id: number;
  lon: number;
  lat: number;
  forecast_place: string | null;
  forecast_page_exists: boolean | null;
  forecast_page_checked_at: string | Date | null;
}

export interface LocalityResult {
  accessPoints: number;
  /** Pages asked for this run, and how many of them MeteoSwiss has. */
  checked: number;
  found: number;
}

export async function assignLocalities(
  db: Db,
  localities: readonly Locality[],
  check: ForecastPageCheck,
  now: Date,
): Promise<LocalityResult> {
  const rows = await queryRows<Row>(
    db,
    sql`SELECT id, ST_X(position) AS lon, ST_Y(position) AS lat, forecast_place, forecast_page_exists,
          forecast_page_checked_at
        FROM nodes WHERE kind = 'access-point'`,
  );
  const recheckBefore = now.getTime() - RECHECK_DAYS * 86_400_000;
  const assigned = rows.map((row) => {
    const locality = nearestLocality({ lon: row.lon, lat: row.lat }, localities);
    const place = locality && forecastPlace(locality.name, locality.postcode);
    const due =
      place !== null &&
      (place !== row.forecast_place ||
        row.forecast_page_exists === null ||
        row.forecast_page_checked_at === null ||
        new Date(row.forecast_page_checked_at).getTime() < recheckBefore);
    return { row, locality, place, due };
  });

  const answers = new Map<string, boolean | null>();
  for (const { place, due } of assigned) {
    if (due && place !== null && !answers.has(place)) {
      answers.set(place, await check(place));
    }
  }

  const updates = assigned.map(({ row, locality, place, due }) => {
    const answer = due && place !== null ? answers.get(place) : undefined;
    const update = { id: row.id, localityName: locality?.name ?? null, place };
    // An answer replaces what was known; without one, a new place starts unknown and the same keeps it.
    if (answer === true || answer === false) {
      return { ...update, exists: answer, checkedAt: now };
    }
    if (place !== row.forecast_place) {
      return { ...update, exists: null, checkedAt: null };
    }
    return { ...update, exists: row.forecast_page_exists, checkedAt: row.forecast_page_checked_at };
  });
  for (let i = 0; i < updates.length; i += CHUNK) {
    const values = updates
      .slice(i, i + CHUNK)
      .map(
        (u) =>
          sql`(${u.id}::int, ${u.localityName}::text, ${u.place}::text, ${u.exists}::boolean, ${
            u.checkedAt === null ? null : new Date(u.checkedAt).toISOString()
          }::timestamptz)`,
      );
    await db.execute(sql`
      UPDATE nodes AS n
      SET locality_name = v.locality_name, forecast_place = v.place, forecast_page_exists = v.page_exists,
        forecast_page_checked_at = v.checked_at
      FROM (VALUES ${sql.join(values, sql`, `)}) AS v (id, locality_name, place, page_exists, checked_at)
      WHERE n.id = v.id`);
  }

  const checked = [...answers.values()];
  return {
    accessPoints: rows.length,
    checked: checked.filter((answer) => answer !== null).length,
    found: checked.filter((answer) => answer === true).length,
  };
}
