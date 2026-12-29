import "server-only";
import type { PointKind } from "@/lib/tours/waypoint-kinds";
import { sql } from "drizzle-orm";
import { forecastPlace, pointPlace } from "@/lib/sources/meteoswiss/forecast-page";
import { forecastVillage, matchingForecastPoint, type ForecastPoint } from "@/lib/sources/meteoswiss/points";
import { nearestLocality, type Locality } from "@/lib/sources/swisstopo-localities/localities";
import { queryRows, type Db } from "@/server/db/query";
import type { ForecastPageCheck } from "./forecast-page";

/**
 * Gives each access point, summit, pass and hut its MeteoSwiss local forecast page, for the links
 * in the weather details. A waypoint that is one of MeteoSwiss's points of interest gets that
 * point's own page (`locality_name` stays null); else an access point gets its nearest
 * locality's page, and a summit, pass or hut none, since a village's forecast is for the valley.
 * The locality may be any distance away or far below: MeteoSwiss has one point per village, and many tours
 * start higher up or outside it. The link names the village, so one sees which place the forecast is for.
 * A page is checked when it is new to the waypoint, not checked yet, or last checked more
 * than `RECHECK_DAYS` ago; each place once per run.
 */

const RECHECK_DAYS = 180;
/** Rows per UPDATE. */
const CHUNK = 500;

interface Row {
  id: number;
  kind: "access-point" | PointKind;
  lon: number;
  lat: number;
  elevation_m: number | null;
  forecast_place: string | null;
  forecast_page_exists: boolean | null;
  forecast_page_checked_at: string | Date | null;
}

export interface ForecastPageResult {
  waypoints: number;
  /** Waypoints that are one of MeteoSwiss's points of interest. */
  ownPages: number;
  /** Pages asked for this run, and how many of them MeteoSwiss has. */
  checked: number;
  found: number;
}

export async function assignForecastPages(
  db: Db,
  sources: { localities: readonly Locality[]; villages: readonly Locality[]; points: readonly ForecastPoint[] },
  check: ForecastPageCheck,
  now: Date,
): Promise<ForecastPageResult> {
  const rows = await queryRows<Row>(
    db,
    sql`SELECT id, kind, ST_X(position) AS lon, ST_Y(position) AS lat, elevation_m, forecast_place,
          forecast_page_exists, forecast_page_checked_at
        FROM nodes WHERE kind <> 'car-park'`,
  );
  const recheckBefore = now.getTime() - RECHECK_DAYS * 86_400_000;
  const assigned = rows.map((row) => {
    const position = { lon: row.lon, lat: row.lat };
    const point = matchingForecastPoint(position, row.elevation_m, sources.points);
    const nearest = point || row.kind !== "access-point" ? null : nearestLocality(position, sources.localities);
    const locality = nearest && forecastVillage(nearest, sources.villages);
    const place = point ? pointPlace(point.name) : locality && forecastPlace(locality.name, locality.postcode);
    const due =
      place !== null &&
      (place !== row.forecast_place ||
        row.forecast_page_exists === null ||
        row.forecast_page_checked_at === null ||
        new Date(row.forecast_page_checked_at).getTime() < recheckBefore);
    return { row, own: point !== null, locality, place, due };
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
    waypoints: rows.length,
    ownPages: assigned.filter(({ own }) => own).length,
    checked: checked.filter((answer) => answer !== null).length,
    found: checked.filter((answer) => answer === true).length,
  };
}
