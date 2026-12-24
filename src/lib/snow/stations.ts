/**
 * Measured snow: snow depth from measuring stations (SLF and MeteoSwiss), shown next to the
 * forecast at each waypoint. Each waypoint gets the nearest station close enough in distance
 * and elevation that has a current measurement; the value is shown as the station reports it,
 * never combined with the forecast and never part of a rating.
 */
import { distanceKm, type LonLat } from "../geo";
import { samplesAlong, type LinePoint } from "../tours/line";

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
  /** Station key (`stationKey`) → its latest snow depth; only stations a waypoint or a line uses. */
  stations: Record<string, StationSnow>;
  /** Weather point (node id) → its station's key; waypoints without a station are missing. */
  nodeStations: Record<string, string>;
  /**
   * Tour (leg id) → the stations along its line that none of its waypoints uses; tours without
   * any are missing. Missing altogether in versions stored before December 2026, which the page
   * reads until the first run after the deploy.
   */
  legStations?: Record<string, RouteStation[]>;
}

/** A station near a tour's line, and how far the route passes at about its elevation. */
export interface RouteStation {
  key: string;
  /** Straight-line distance, to 100 m. */
  distanceKm: number;
}

/** A tour's line and the waypoints it already shows stations for. */
export interface SnowLine {
  legId: number;
  /** With elevations: without them a station's can't be compared. */
  line: readonly LinePoint[];
  nodeIds: readonly number[];
}

/** A station with its current measurement. */
export interface StationMeasurement {
  station: SnowStation;
  depthCm: number;
  measuredAt: string;
}

/** How far a station may be from a waypoint, and how much higher or lower, to stand for it. */
export const MAX_KM = 15;
export const MAX_ELEVATION_M = 300;
/** A measurement older than this doesn't count: MeteoSwiss's manual stations publish a day or two late. */
export const MAX_AGE_DAYS = 3;
const MAX_AGE_MS = MAX_AGE_DAYS * 86_400_000;
/** How closely a line is searched: a station's distance is off by less than 100 m from 200 m away. */
const SAMPLE_KM = 0.25;
/** Stations shown along a route, besides those of its waypoints. */
export const MAX_ROUTE_STATIONS = 3;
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
function withinReach(position: LonLat, elevationM: number, station: SnowStation): boolean {
  return (
    Math.abs(station.elevationM - elevationM) <= MAX_ELEVATION_M && distanceKm(position, station.position) <= MAX_KM
  );
}

/**
 * The station for a waypoint: within 15 km and 300 m of elevation, the one with the least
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

/** The places along a line where stations are looked for. */
export function snowSamples(line: readonly LinePoint[]): LinePoint[] {
  return samplesAlong(line, SAMPLE_KM);
}

/** Whether `station` is close enough to one of these places to stand for it. */
export function nearAny(places: readonly (LonLat & { elevationM: number | null })[], station: SnowStation): boolean {
  return places.some((place) => place.elevationM !== null && withinReach(place, place.elevationM, station));
}

/**
 * Up to three stations for the places between the waypoints: as close to the line as a
 * waypoint's station to its waypoint, nearest first, each more than 300 m higher or lower than
 * the waypoints' stations (`shown`) and the ones before it, so it adds an elevation.
 */
export function stationsAlong(
  line: readonly LinePoint[],
  stations: readonly SnowStation[],
  shown: readonly SnowStation[],
): RouteStation[] {
  const samples = snowSamples(line);
  const near = stations
    .flatMap((station) => {
      const distances = samples.flatMap((place) =>
        place.elevationM !== null && withinReach(place, place.elevationM, station)
          ? [distanceKm(place, station.position)]
          : [],
      );
      return distances.length > 0 ? [{ station, distanceKm: Math.min(...distances) }] : [];
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
  const elevations = shown.map((station) => station.elevationM);
  const chosen: RouteStation[] = [];
  for (const { station, distanceKm: distance } of near) {
    if (
      chosen.length < MAX_ROUTE_STATIONS &&
      elevations.every((elevationM) => Math.abs(elevationM - station.elevationM) > MAX_ELEVATION_M)
    ) {
      chosen.push({ key: stationKey(station), distanceKm: Math.round(distance * 10) / 10 });
      elevations.push(station.elevationM);
    }
  }
  return chosen;
}

/** Each waypoint's station and each line's further ones, with the measurements of the stations used. */
export function matchStations(
  nodes: readonly (LonLat & { id: number; elevationM: number | null })[],
  lines: readonly SnowLine[],
  measurements: readonly StationMeasurement[],
): MeasuredSnow {
  const stations = measurements.map(({ station }) => station);
  const stationOf = new Map(nodes.map((node) => [node.id, nearestStation(node, node.elevationM, stations)]));
  const nodeStations: MeasuredSnow["nodeStations"] = {};
  for (const [id, station] of stationOf) {
    if (station) {
      nodeStations[String(id)] = stationKey(station);
    }
  }
  const legStations: NonNullable<MeasuredSnow["legStations"]> = {};
  for (const { legId, line, nodeIds } of lines) {
    const shown = nodeIds.flatMap((id) => stationOf.get(id) ?? []);
    const along = stationsAlong(line, stations, shown);
    if (along.length > 0) {
      legStations[String(legId)] = along;
    }
  }
  const used = new Set([
    ...Object.values(nodeStations),
    ...Object.values(legStations).flatMap((along) => along.map(({ key }) => key)),
  ]);
  return {
    stations: Object.fromEntries(
      measurements.flatMap(({ station: { position: _position, ...station }, depthCm, measuredAt }) => {
        const key = stationKey(station);
        return used.has(key) ? [[key, { ...station, depthCm, measuredAt }]] : [];
      }),
    ),
    nodeStations,
    legStations,
  };
}
