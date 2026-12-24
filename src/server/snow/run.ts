import "server-only";
import { latestMeteoSwissDepth, METEOSWISS_NETWORKS, parseMeteoSwissStations } from "@/lib/sources/meteoswiss/stations";
import { latestSlfDepths, parseSlfStations, SLF_NETWORKS, type SlfNetwork } from "@/lib/sources/slf/measurements";
import {
  isCurrent,
  matchStations,
  nearAny,
  snowSamples,
  stationKey,
  type SnowStation,
  type StationMeasurement,
} from "@/lib/snow/stations";
import type { WithDb } from "@/server/db/client";
import type { MeteoSwissStationClient } from "@/server/sources/meteoswiss/stations";
import type { SlfMeasurementClient } from "@/server/sources/slf/measurements";
import { waypointNodes } from "@/server/weather/store";
import { saveMeasuredSnow, snowLines } from "./store";

/**
 * The snow run (see docs/ARCHITECTURE.md, "Measured snow"), twice a day with the avalanche run:
 * the latest snow depth of SLF's and MeteoSwiss's stations, and for every weather point the
 * nearest station with a current measurement, and for every ski and snowshoe tour with a line the
 * further stations along it, stored under a new version. Values are stored as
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
  /** Tours with a line that is searched for stations, and those with one its waypoints don't show. */
  lines: number;
  linesMatched: number;
  /** Stations with a current measurement, and how many of them a weather point or a line uses. */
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
  const nodes = await withDb(waypointNodes);
  const lines = await withDb(snowLines);
  const samples = lines.flatMap(({ line }) => snowSamples(line));
  /** Stations with a current measurement, by key. */
  const measuring = new Map<string, StationMeasurement>();
  const add = (station: SnowStation, depth: Depth | null | undefined) => {
    if (depth && isCurrent(depth.measuredAt, at)) {
      measuring.set(stationKey(station), { station, ...depth });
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
    // One file per station: only those a waypoint or a line could use.
    const near = stations.filter((station) => nearAny(nodes, station) || nearAny(samples, station));
    for (const station of near) {
      const csv = await meteoswiss.stationData(network, station.code);
      add(station, csv === null ? null : latestMeteoSwissDepth(csv, network));
    }
    log(`${network}: ${stations.length} stations measure snow depth, ${near.length} near a waypoint or a line`);
  }

  const data = matchStations(nodes, lines, [...measuring.values()]);
  const version = await withDb((db) => saveMeasuredSnow(db, data, at));
  return {
    version,
    nodes: nodes.length,
    matched: Object.keys(data.nodeStations).length,
    lines: lines.length,
    linesMatched: Object.keys(data.legStations ?? {}).length,
    measuring: measuring.size,
    used: Object.keys(data.stations).length,
  };
}
