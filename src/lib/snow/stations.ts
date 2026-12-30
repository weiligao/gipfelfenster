/**
 * Measured snow: snow depth from measuring stations (SLF and MeteoSwiss), listed per tour next to
 * the forecast. Each waypoint of a tour gets the nearest station close enough to it in distance and
 * elevation that has a current measurement; the value is shown as the station reports it, never combined with the
 * forecast and never part of a rating.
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

/** A station's latest snow depth, as stored per run and listed with a tour. */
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
  /** Station key (`stationKey`) → its latest snow depth; only stations near a tour. */
  stations: Record<string, StationSnow>;
  /** Tour (leg id) → the stations near its waypoints; tours without any are missing. */
  legStations: Record<string, NearbyStation[]>;
}

/** A station near a tour's waypoints, and the nearest one at about its elevation. */
export interface NearbyStation {
  key: string;
  /** The waypoint's node ID. */
  nodeId: number;
  /** Straight-line distance, to 100 m. */
  distanceKm: number;
}

/** A tour and the places its stations are looked for: its waypoints. */
export interface SnowTour {
  legId: number;
  places: readonly SnowPlace[];
}

/** A waypoint of a tour; without an elevation a station's can't be compared, so it has none. */
export type SnowPlace = LonLat & { id: number; elevationM: number | null };

/** A station with its current measurement. */
export interface StationMeasurement {
  station: SnowStation;
  depthCm: number;
  measuredAt: string;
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

/** Whether `station` is close enough to a place to stand for it. */
function withinReach(place: SnowPlace, station: SnowStation): boolean {
  return (
    place.elevationM !== null &&
    Math.abs(station.elevationM - place.elevationM) <= MAX_ELEVATION_M &&
    distanceKm(place, station.position) <= MAX_KM
  );
}

/** Whether `station` is close enough to one of these places to stand for it. */
export function nearAny(places: readonly SnowPlace[], station: SnowStation): boolean {
  return places.some((place) => withinReach(place, station));
}

/**
 * For each of these places the nearest station that stands for it, if any: nobody compares several. A station within
 * reach of more than one place counts for the nearest.
 */
export function stationsNear(places: readonly SnowPlace[], stations: readonly SnowStation[]): NearbyStation[] {
  const byPlace = new Map<number, NearbyStation>();
  for (const station of stations) {
    const [nearest] = places
      .filter((place) => withinReach(place, station))
      .map((place) => ({ nodeId: place.id, distanceKm: distanceKm(place, station.position) }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
    if (nearest && nearest.distanceKm < (byPlace.get(nearest.nodeId)?.distanceKm ?? Infinity)) {
      byPlace.set(nearest.nodeId, { key: stationKey(station), ...nearest });
    }
  }
  return [...byPlace.values()].map((near) => ({ ...near, distanceKm: Math.round(near.distanceKm * 10) / 10 }));
}

/** Each tour's stations, with the measurements of the stations used. */
export function matchStations(tours: readonly SnowTour[], measurements: readonly StationMeasurement[]): MeasuredSnow {
  const stations = measurements.map(({ station }) => station);
  const legStations: MeasuredSnow["legStations"] = {};
  for (const { legId, places } of tours) {
    const near = stationsNear(places, stations);
    if (near.length > 0) {
      legStations[String(legId)] = near;
    }
  }
  const used = new Set(Object.values(legStations).flatMap((near) => near.map(({ key }) => key)));
  return {
    stations: Object.fromEntries(
      measurements.flatMap(({ station: { position: _position, ...station }, depthCm, measuredAt }) => {
        const key = stationKey(station);
        return used.has(key) ? [[key, { ...station, depthCm, measuredAt }]] : [];
      }),
    ),
    legStations,
  };
}
