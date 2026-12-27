/**
 * Reads MeteoSwiss's list of local forecast points (open data, `ogd-local-forecasting_meta_point.csv`):
 * stations, postcode areas and points of interest such as summits, passes and huts. The areas and
 * the points of interest have local forecast pages, the latter addressed by name alone.
 */
import { distanceKm, type LonLat } from "../../geo";
import { nearestLocality, type Locality } from "../swisstopo-localities/localities";
import { forecastPlace } from "./forecast-page";

export interface ForecastPoint {
  name: string;
  elevationM: number | null;
  position: LonLat;
}

/** point_type_id (1 is a station). */
const POSTCODE_AREA = "2";
const POINT_OF_INTEREST = "3";

/** How far a waypoint may lie from a point of interest and still be the same place. */
const MAX_KM = 0.3;
const MAX_ELEVATION_M = 150;
/** How far apart swisstopo and MeteoSwiss may place the same village. */
const MAX_VILLAGE_KM = 2;

/** The points of interest. */
export function parseForecastPoints(text: string): ForecastPoint[] {
  return parsePoints(text, POINT_OF_INTEREST).map(({ name, elevationM, position }) => ({ name, elevationM, position }));
}

/** The postcode areas, each named after its village. */
export function parseForecastVillages(text: string): Locality[] {
  return parsePoints(text, POSTCODE_AREA).map(({ name, postcode, position }) => ({ name, postcode, position }));
}

function parsePoints(text: string, wantedType: string): (ForecastPoint & { postcode: string })[] {
  const [header, ...lines] = text.replace(/^﻿/, "").split(/\r?\n/);
  const columns = (header ?? "").split(";");
  const column = (name: string): number => {
    const index = columns.indexOf(name);
    if (index < 0) {
      throw new Error(`The MeteoSwiss point list has no ${name} column`);
    }
    return index;
  };
  const type = column("point_type_id");
  const code = column("postal_code");
  const name = column("point_name");
  const elevation = column("point_height_masl");
  const lat = column("point_coordinates_wgs84_lat");
  const lon = column("point_coordinates_wgs84_lon");

  const points: (ForecastPoint & { postcode: string })[] = [];
  for (const line of lines) {
    const fields = line.split(";");
    if (fields[type]?.trim() !== wantedType) {
      continue;
    }
    const height = Number(fields[elevation]);
    const point = {
      name: fields[name]?.trim() ?? "",
      postcode: fields[code]?.trim() ?? "",
      elevationM: fields[elevation]?.trim() && Number.isFinite(height) ? Math.round(height) : null,
      position: { lon: Number(fields[lon]), lat: Number(fields[lat]) },
    };
    if (point.name && Number.isFinite(point.position.lon) && Number.isFinite(point.position.lat)) {
      points.push(point);
    }
  }
  return points;
}

/**
 * The point of interest that is the same place as a waypoint: the nearest one within 300 m,
 * and within 150 m of elevation when both elevations are known. Null without one.
 */
export function matchingForecastPoint(
  position: LonLat,
  elevationM: number | null,
  points: readonly ForecastPoint[],
): ForecastPoint | null {
  let best: { point: ForecastPoint; km: number } | null = null;
  for (const point of points) {
    const km = distanceKm(position, point.position);
    const sameHeight =
      elevationM === null || point.elevationM === null || Math.abs(elevationM - point.elevationM) <= MAX_ELEVATION_M;
    if (km <= MAX_KM && sameHeight && (best === null || km < best.km)) {
      best = { point, km };
    }
  }
  return best?.point ?? null;
}

/**
 * The village MeteoSwiss forecasts for at a locality of swisstopo's directory: the locality itself
 * where MeteoSwiss lists its name, otherwise the nearest village with its postcode within 2 km
 * (Gibswil is Gibswil-Ried). Farther away it is another village, and the locality stays.
 */
export function forecastVillage(locality: Locality, villages: readonly Locality[]): Locality {
  const candidates = villages.filter(({ postcode }) => postcode === locality.postcode);
  const place = forecastPlace(locality.name, locality.postcode);
  if (candidates.some(({ name, postcode }) => forecastPlace(name, postcode) === place)) {
    return locality;
  }
  const nearest = nearestLocality(locality.position, candidates);
  return nearest && distanceKm(locality.position, nearest.position) <= MAX_VILLAGE_KM ? nearest : locality;
}
