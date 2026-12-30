import type { LonLat } from "../geo";

export type Box = [west: number, south: number, east: number, north: number];

/** The map's size, and the room it leaves around what it fits, in pixels. */
interface Frame {
  width: number;
  height: number;
  /** Left and right. */
  side: number;
  /** Above and below. */
  top: number;
}

/** No closer than this. */
export const MAX_FIT_ZOOM = 14;
/** MapLibre's world has 512 pixels at zoom 0. */
const LON_PER_PIXEL = 360 / 512 / 2 ** MAX_FIT_ZOOM;
/** A degree of latitude is about 1.5 times as long as one of longitude here. */
const LON_PER_LAT = 1.5;
/** So that half a number at the edge isn't cut off. */
const EDGE = 20;

/** What the map shows once it fits `box`: more than that, as it seldom has the same shape. */
export function shownWithin([west, south, east, north]: Box, { width, height, side, top }: Frame): Box {
  const lonPerPixel = Math.max(
    LON_PER_PIXEL,
    (east - west) / (width - 2 * side),
    ((north - south) * LON_PER_LAT) / (height - 2 * top),
  );
  const [lon, lat] = [(west + east) / 2, (south + north) / 2];
  const lonReach = (width / 2 - EDGE) * lonPerPixel;
  const latReach = ((height / 2 - EDGE) * lonPerPixel) / LON_PER_LAT;
  return [lon - lonReach, lat - latReach, lon + lonReach, lat + latReach];
}

export const isIn = ([west, south, east, north]: Box, { lon, lat }: LonLat) =>
  lon >= west && lon <= east && lat >= south && lat <= north;
