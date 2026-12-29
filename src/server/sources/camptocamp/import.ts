import "server-only";
import { camptocampActivitiesOf, mapRoute } from "@/lib/sources/camptocamp/route";
import { gainsHut, type NamedPlaces } from "@/lib/tours/named-places";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import type { Coverage } from "@/lib/sources/camptocamp/day-tours";
import { parseOfficialStops } from "@/lib/sources/bav/stops";
import { parseStops } from "@/lib/sources/gtfs/stops";
import { parseForecastPoints, parseForecastVillages } from "@/lib/sources/meteoswiss/points";
import { parseLocalities } from "@/lib/sources/swisstopo-localities/localities";
import { planFetch } from "@/lib/sources/camptocamp/plan";
import { trimRoute } from "@/lib/sources/camptocamp/trim";
import type { CamptocampClient } from "./client";
import { setMeta } from "@/server/db/meta";
import { activeRoutes, replaceStops, routeVersions, saveRoute, withdrawRoutes, writeDayTours } from "./store";
import type { Db } from "@/server/db/query";
import type { ForecastPageCheck } from "@/server/sources/meteoswiss/forecast-page";
import { assignForecastPages, type ForecastPageResult } from "@/server/sources/meteoswiss/forecast-pages";

/**
 * The Camptocamp import (see docs/ARCHITECTURE.md, "Camptocamp import"): stops from the GTFS
 * feed, new and changed Camptocamp routes, then the day tours rebuilt from all stored routes,
 * and each access point's locality from swisstopo's directory, for the MeteoSwiss link.
 */

/** Stop fetching when this many routes in a row fail: Camptocamp is probably down. */
const MAX_FAILURES_IN_A_ROW = 20;

/**
 * Refuse to withdraw more than this share of the active routes (and more than
 * `MIN_WITHDRAW_LIMIT`) in one run: a route list that came back short during a Camptocamp
 * incident would otherwise withdraw those tours, and their IDs change when they return.
 */
const MAX_WITHDRAW_SHARE = 0.05;
const MIN_WITHDRAW_LIMIT = 50;

export interface ImportOptions {
  db: Db;
  client: CamptocampClient;
  /** Contents of the GTFS feed's `stops.txt`. */
  stopsCsv: string;
  /** The Federal Office of Transport's list of stops. */
  officialStopsCsv: string;
  /** Contents of swisstopo's locality directory (WGS84 CSV). */
  localitiesCsv: string;
  /** Contents of MeteoSwiss's list of local forecast points. */
  forecastPointsCsv: string;
  checkForecastPage: ForecastPageCheck;
  /** swisstopo's names, and huts abroad. */
  places: NamedPlaces;
  /** Fetch every listed route, not only new and changed ones. */
  full: boolean;
  /** Withdraw unlisted routes even beyond `MAX_WITHDRAW_SHARE` (after checking Camptocamp). */
  allowWithdraw?: boolean;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface ImportResult {
  importedAt: string;
  full: boolean;
  stops: number;
  /** Those the timetable lacks. */
  untimedStops: number;
  listed: number;
  fetched: number;
  /** Routes that couldn't be fetched; the next run tries them again. */
  failed: number[];
  withdrawn: number;
  coverage: Coverage;
  /** Tours with a hut abroad that neither swisstopo nor Camptocamp has. */
  withHutAbroad: number;
  forecastPages: ForecastPageResult;
}

export async function runCamptocampImport({
  db,
  client,
  stopsCsv,
  officialStopsCsv,
  localitiesCsv,
  forecastPointsCsv,
  checkForecastPage,
  places,
  full,
  allowWithdraw = false,
  now = () => new Date(),
  log = () => {},
}: ImportOptions): Promise<ImportResult> {
  const startedAt = now();

  const stops = parseStops(stopsCsv);
  const untimedStops = await replaceStops(db, stops, startedAt, parseOfficialStops(officialStopsCsv));
  log(`Stops: ${stops.length}, and ${untimedStops} without a timetable`);

  const listed = new Map<number, number>();
  for (const activity of camptocampActivitiesOf(TOUR_ACTIVITIES)) {
    for (const [id, version] of await client.listRoutes(activity)) {
      listed.set(id, Math.max(version, listed.get(id) ?? 0));
    }
  }
  const stored = await routeVersions(db);
  const plan = planFetch(listed, stored, full);
  log(`Routes listed: ${listed.size}; to fetch: ${plan.fetch.length}; no longer listed: ${plan.withdraw.length}`);
  const active = [...stored.values()].filter((known) => !known.withdrawn).length;
  const withdrawLimit = Math.max(MIN_WITHDRAW_LIMIT, Math.floor(active * MAX_WITHDRAW_SHARE));
  if (plan.withdraw.length > withdrawLimit && !allowWithdraw) {
    throw new Error(
      `${plan.withdraw.length} of ${active} routes are no longer listed (limit ${withdrawLimit}); ` +
        "nothing was withdrawn. If Camptocamp really removed them, run again with --allow-withdraw.",
    );
  }

  const failed: number[] = [];
  const gone: number[] = [];
  let failuresInARow = 0;
  for (const [i, id] of plan.fetch.entries()) {
    try {
      const raw = await client.getRoute(id);
      if (raw === null) {
        gone.push(id);
      } else {
        const payload = trimRoute(raw, places);
        const version = typeof payload?.version === "number" ? payload.version : (listed.get(id) ?? 0);
        await saveRoute(db, { id, version, payload, fetchedAt: now() });
      }
      failuresInARow = 0;
    } catch (err) {
      failed.push(id);
      failuresInARow++;
      log(`Route ${id}: ${err instanceof Error ? err.message : String(err)}`);
      if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        throw new Error(`${failuresInARow} routes in a row failed; stopping. Fetched routes are saved.`);
      }
    }
    if ((i + 1) % 100 === 0) {
      log(`Fetched ${i + 1} of ${plan.fetch.length}`);
    }
  }
  await withdrawRoutes(db, [...plan.withdraw, ...gone], startedAt);

  const records = await activeRoutes(db);
  const mappings = records.map((record) => mapRoute(record.payload, places, record.fetchedAt.toISOString()));
  const coverage = await writeDayTours(db, mappings, startedAt);

  const forecastPages = await assignForecastPages(
    db,
    {
      localities: parseLocalities(localitiesCsv),
      villages: parseForecastVillages(forecastPointsCsv),
      points: parseForecastPoints(forecastPointsCsv),
    },
    checkForecastPage,
    startedAt,
  );
  log(
    `Forecast pages: ${forecastPages.waypoints} waypoints, ${forecastPages.ownPages} with their own; ${forecastPages.checked} MeteoSwiss pages checked`,
  );

  const result: ImportResult = {
    importedAt: startedAt.toISOString(),
    full,
    stops: stops.length,
    untimedStops,
    listed: listed.size,
    fetched: plan.fetch.length - failed.length - gone.length,
    failed,
    withdrawn: plan.withdraw.length + gone.length,
    coverage,
    withHutAbroad: mappings
      .flatMap((mapping) => (mapping.ok ? mapping.tours : []))
      .filter((tour) => gainsHut(tour, places)).length,
    forecastPages,
  };
  await setMeta(db, "tours", result, startedAt);
  return result;
}
