import "server-only";
import { latestMeteoSwissDepth, METEOSWISS_NETWORKS, parseMeteoSwissStations } from "@/lib/sources/meteoswiss/stations";
import { latestSlfDepths, parseSlfStations, SLF_NETWORKS, type SlfNetwork } from "@/lib/sources/slf/measurements";
import {
  isCurrent,
  nearestStation,
  stationKey,
  withinReach,
  type MeasuredSnow,
  type SnowStation,
} from "@/lib/snow/stations";
import type { WithDb } from "@/server/db/client";
import type { MeteoSwissStationClient } from "@/server/sources/meteoswiss/stations";
import type { SlfMeasurementClient } from "@/server/sources/slf/measurements";
import { weatherNodes } from "@/server/weather/store";
import { saveMeasuredSnow } from "./store";

/**
 * The snow run (see docs/ARCHITECTURE.md, "Measured snow"), twice a day with the avalanche run:
 * the latest snow depth of SLF's and MeteoSwiss's stations, and for every weather point the
 * nearest station with a current measurement, stored under a new version. Values are stored as
 * the stations report them.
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
  nodes: number;
  /** Weather points with a station. */
  matched: number;
  /** Stations with a current measurement, and how many of them a weather point uses. */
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
  const nodes = await withDb(weatherNodes);
  /** Stations with a current measurement, by key. */
  const measuring = new Map<string, { station: SnowStation; depth: Depth }>();
  const add = (station: SnowStation, depth: Depth | null | undefined) => {
    if (depth && isCurrent(depth.measuredAt, at)) {
      measuring.set(stationKey(station), { station, depth });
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
    // One file per station: only those a waypoint could use.
    const near = stations.filter((station) =>
      nodes.some((node) => node.elevationM !== null && withinReach(node, node.elevationM, station)),
    );
    for (const station of near) {
      const csv = await meteoswiss.stationData(network, station.code);
      add(station, csv === null ? null : latestMeteoSwissDepth(csv, network));
    }
    log(`${network}: ${stations.length} stations measure snow depth, ${near.length} near a waypoint`);
  }

  const candidates = [...measuring.values()].map(({ station }) => station);
  const data: MeasuredSnow = { stations: {}, nodeStations: {} };
  for (const node of nodes) {
    const station = nearestStation(node, node.elevationM, candidates);
    const entry = station && measuring.get(stationKey(station));
    if (!station || !entry) {
      continue;
    }
    const key = stationKey(station);
    data.nodeStations[String(node.id)] = key;
    data.stations[key] = {
      network: station.network,
      code: station.code,
      name: station.name,
      elevationM: station.elevationM,
      ...entry.depth,
    };
  }
  const version = await withDb((db) => saveMeasuredSnow(db, data, at));
  return {
    version,
    nodes: nodes.length,
    matched: Object.keys(data.nodeStations).length,
    measuring: measuring.size,
    used: Object.keys(data.stations).length,
  };
}
