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
