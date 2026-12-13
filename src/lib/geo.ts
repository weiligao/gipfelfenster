export interface LonLat {
  lon: number;
  lat: number;
}

/** Radius of the sphere used by Web Mercator (EPSG:3857), in metres. */
const EARTH_RADIUS_M = 6_378_137;

/** Converts Web Mercator coordinates (EPSG:3857, Camptocamp's geometries) to WGS84 degrees. */
export function webMercatorToLonLat([x, y]: readonly [number, number]): LonLat {
  return {
    lon: (x / EARTH_RADIUS_M) * (180 / Math.PI),
    lat: (2 * Math.atan(Math.exp(y / EARTH_RADIUS_M)) - Math.PI / 2) * (180 / Math.PI),
  };
}

/** Mean Earth radius for great-circle distances, in kilometres. */
const MEAN_EARTH_RADIUS_KM = 6371;

/** Straight-line (great-circle) distance between two points, in kilometres. */
export function distanceKm(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * MEAN_EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}
