/**
 * Reads MeteoSwiss's list of local forecast points (open data, `ogd-local-forecasting_meta_point.csv`):
 * stations, postcode areas and points of interest such as summits, passes and huts. Only the
 * points of interest are kept: they have local forecast pages of their own, addressed by name.
 */
import { distanceKm, type LonLat } from "../../geo";

export interface ForecastPoint {
  name: string;
  elevationM: number | null;
  position: LonLat;
}

/** point_type_id of a point of interest (1 is a station, 2 a postcode area). */
const POINT_OF_INTEREST = "3";

/** How far a waypoint may lie from a point of interest and still be the same place. */
const MAX_KM = 0.3;
const MAX_ELEVATION_M = 150;

export function parseForecastPoints(text: string): ForecastPoint[] {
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
  const name = column("point_name");
  const elevation = column("point_height_masl");
  const lat = column("point_coordinates_wgs84_lat");
  const lon = column("point_coordinates_wgs84_lon");

  const points: ForecastPoint[] = [];
  for (const line of lines) {
    const fields = line.split(";");
    if (fields[type]?.trim() !== POINT_OF_INTEREST) {
      continue;
    }
    const height = Number(fields[elevation]);
    const point = {
      name: fields[name]?.trim() ?? "",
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
