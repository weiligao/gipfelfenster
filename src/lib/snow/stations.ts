/**
 * Measured snow: snow depth from measuring stations (SLF and MeteoSwiss), shown next to the
 * forecast at each waypoint. Each waypoint gets the nearest station close enough in distance
 * and elevation that has a current measurement; the value is shown as the station reports it,
 * never combined with the forecast and never part of a rating.
 */
import { distanceKm, type LonLat } from "../geo";

/** The station networks: SLF's automatic (IMIS) and manual stations, MeteoSwiss's automatic (SwissMetNet) and manual ones. */
export type SnowNetwork = "slf-imis" | "slf-manual" | "meteoswiss-automatic" | "meteoswiss-manual";

export interface SnowStation {
  network: SnowNetwork;
  /** The network's station code, e.g. "GOS2" (SLF) or "GUE" (MeteoSwiss). */
  code: string;
  name: string;
  elevationM: number;
  position: LonLat;
}

/** A station's latest snow depth, as stored per run and shown under a waypoint. */
export interface StationSnow {
  network: SnowNetwork;
  code: string;
  name: string;
  elevationM: number;
  depthCm: number;
  /** When it was measured (ISO). */
  measuredAt: string;
}

/** One snow run's measurements, as stored (`snow_measurements`). */
export interface MeasuredSnow {
  /** Station key (`stationKey`) → its latest snow depth; only stations a waypoint uses. */
  stations: Record<string, StationSnow>;
  /** Weather point (node id) → its station's key; waypoints without a station are missing. */
  nodeStations: Record<string, string>;
}

/**
 * How far a station may be from a waypoint, and how much higher or lower, to stand for it. Close on
 * purpose: snow differs from valley to valley, so rather no measurement than one from the next valley.
 */
export const MAX_KM = 5;
export const MAX_ELEVATION_M = 300;
/** A measurement older than this doesn't count: MeteoSwiss's manual stations publish a day or two late. */
export const MAX_AGE_DAYS = 3;
const MAX_AGE_MS = MAX_AGE_DAYS * 86_400_000;
/** In ranking, 100 m of elevation weighs like 1 km of distance. */
export const METERS_PER_KM = 100;

export function stationKey(station: Pick<SnowStation, "network" | "code">): string {
  return `${station.network}:${station.code}`;
}

export function provider(network: SnowNetwork): "slf" | "meteoswiss" {
  return network.startsWith("slf") ? "slf" : "meteoswiss";
}

/** Whether a measurement made at `measuredAt` is recent enough at `now`. */
export function isCurrent(measuredAt: string, now: Date): boolean {
  return now.getTime() - Date.parse(measuredAt) <= MAX_AGE_MS;
}

/** Whether `station` is close enough to a waypoint to stand for it. */
export function withinReach(position: LonLat, elevationM: number, station: SnowStation): boolean {
  return (
    Math.abs(station.elevationM - elevationM) <= MAX_ELEVATION_M && distanceKm(position, station.position) <= MAX_KM
  );
}

/**
 * The station for a waypoint: within 5 km and 300 m of elevation, the one with the least
 * distance plus elevation difference (100 m counting as 1 km). Null without one, and for a
 * waypoint without an elevation, which can't be compared.
 */
export function nearestStation(
  position: LonLat,
  elevationM: number | null,
  stations: readonly SnowStation[],
): SnowStation | null {
  if (elevationM === null) {
    return null;
  }
  let best: { station: SnowStation; score: number } | null = null;
  for (const station of stations) {
    if (!withinReach(position, elevationM, station)) {
      continue;
    }
    const score = distanceKm(position, station.position) + Math.abs(station.elevationM - elevationM) / METERS_PER_KM;
    if (best === null || score < best.score) {
      best = { station, score };
    }
  }
  return best?.station ?? null;
}
