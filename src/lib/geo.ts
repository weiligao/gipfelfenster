export interface LonLat {
  lon: number;
  lat: number;
}

/** Radius of the sphere used by Web Mercator (EPSG:3857), in meters. */
const EARTH_RADIUS_M = 6_378_137;

/** Converts Web Mercator coordinates (EPSG:3857, Camptocamp's geometries) to WGS84 degrees. */
export function webMercatorToLonLat([x, y]: readonly [number, number]): LonLat {
  return {
    lon: (x / EARTH_RADIUS_M) * (180 / Math.PI),
    lat: (2 * Math.atan(Math.exp(y / EARTH_RADIUS_M)) - Math.PI / 2) * (180 / Math.PI),
  };
}

/** Mean Earth radius for great-circle distances, in kilometers. */
const MEAN_EARTH_RADIUS_KM = 6371;

/** Straight-line (great-circle) distance between two points, in kilometers. */
export function distanceKm(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * MEAN_EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** The reverse of `lv95ToLonLat`, as precise. */
export function lonLatToLv95({ lon, lat }: LonLat): [east: number, north: number] {
  const x = (lat * 3600 - 169_028.66) / 10_000;
  const y = (lon * 3600 - 26_782.5) / 10_000;
  return [
    2_600_072.37 + 211_455.93 * y - 10_938.51 * y * x - 0.36 * y * x ** 2 - 44.54 * y ** 3,
    1_200_147.07 + 308_807.95 * x + 3745.25 * y ** 2 + 76.63 * x ** 2 - 194.56 * y ** 2 * x + 119.79 * x ** 3,
  ];
}

/**
 * Converts Swiss coordinates (LV95, EPSG:2056) to WGS84 degrees with swisstopo's approximate
 * formulas ("Approximate formulas for the transformation between Swiss projection
 * coordinates and WGS84"), within about 1 m in Switzerland.
 */
export function lv95ToLonLat([east, north]: readonly [number, number]): LonLat {
  const y = (east - 2_600_000) / 1_000_000;
  const x = (north - 1_200_000) / 1_000_000;
  const lon = 2.6779094 + 4.728982 * y + 0.791484 * y * x + 0.1306 * y * x ** 2 - 0.0436 * y ** 3;
  const lat = 16.9023892 + 3.238272 * x - 0.270978 * y ** 2 - 0.002528 * x ** 2 - 0.0447 * y ** 2 * x - 0.014 * x ** 3;
  return { lon: (lon * 100) / 36, lat: (lat * 100) / 36 };
}
