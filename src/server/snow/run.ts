import "server-only";
import { latestMeteoSwissDepth, METEOSWISS_NETWORKS, parseMeteoSwissStations } from "@/lib/sources/meteoswiss/stations";
import { latestSlfDepths, parseSlfStations, SLF_NETWORKS, type SlfNetwork } from "@/lib/sources/slf/measurements";
import {
  isCurrent,
  matchStations,
  nearAny,
  provider,
  type SnowStation,
  type StationMeasurement,
} from "@/lib/snow/stations";
import type { WithDb } from "@/server/db/client";
import type { MeteoSwissStationClient } from "@/server/sources/meteoswiss/stations";
import type { SlfMeasurementClient } from "@/server/sources/slf/measurements";
import { saveMeasuredSnow, snowTours } from "./store";

/**
 * The snow run (see docs/ARCHITECTURE.md, "Measured snow"), twice a day with the avalanche run:
 * the latest snow depth of SLF's and MeteoSwiss's stations, and for every ski and snowshoe tour the
 * stations near its route, stored under a new version. Values are stored as the stations report them.
 */

export interface SnowOptions {
  withDb: WithDb;
  slf: SlfMeasurementClient;
  meteoswiss: MeteoSwissStationClient;
  now?: () => Date;
  log?: (line: string) => void;
}

export interface SnowResult {
  version: number;
  /** Ski and snowshoe tours, and those with a station nearby. */
  tours: number;
  matched: number;
  /** Stations with a current measurement, and how many of them are near a tour. */
  measuring: number;
  used: number;
}

type Depth = { depthCm: number; measuredAt: string };

export async function runSnow({
  withDb,
  slf,
  meteoswiss,
  now = () => new Date(),
  log = () => {},
}: SnowOptions): Promise<SnowResult> {
  const at = now();
  const tours = await withDb(snowTours);
  /**
   * Stations with a current measurement, by provider and code: about 35 of MeteoSwiss's stations are
   * in both its networks under one code, at the same place, and count once, with the later measurement.
   */
  const measuring = new Map<string, StationMeasurement>();
  const add = (station: SnowStation, depth: Depth | null | undefined) => {
    const key = `${provider(station.network)}:${station.code}`;
    const other = measuring.get(key);
    if (depth && isCurrent(depth.measuredAt, at) && !(other && other.measuredAt > depth.measuredAt)) {
      measuring.set(key, { station, ...depth });
    }
  };

  for (const network of Object.keys(SLF_NETWORKS) as SlfNetwork[]) {
    const stations = parseSlfStations(await slf.stations(network), network);
    const depths = latestSlfDepths(await slf.measurements(network));
    stations.forEach((station) => add(station, depths.get(station.code)));
    log(`${network}: ${stations.length} stations measure snow depth, ${depths.size} with a value`);
  }

  for (const network of METEOSWISS_NETWORKS) {
    const stations = parseMeteoSwissStations(
      await meteoswiss.stationList(network),
      await meteoswiss.inventory(network),
      network,
    );
    // One file per station: only those near a tour.
    const near = stations.filter((station) => tours.some(({ places }) => nearAny(places, station)));
    for (const station of near) {
      const csv = await meteoswiss.stationData(network, station.code);
      add(station, csv === null ? null : latestMeteoSwissDepth(csv, network));
    }
    log(`${network}: ${stations.length} stations measure snow depth, ${near.length} near a tour`);
  }

  const data = matchStations(tours, [...measuring.values()]);
  const version = await withDb((db) => saveMeasuredSnow(db, data, at));
  return {
    version,
    tours: tours.length,
    matched: Object.keys(data.legStations).length,
    measuring: measuring.size,
    used: Object.keys(data.stations).length,
  };
}
