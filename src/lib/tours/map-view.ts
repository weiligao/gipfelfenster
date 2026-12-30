import type { LonLat } from "../geo";
import { boundsOf } from "./clusters";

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

/**
 * Tours of several days among variants reach much further than the others: so many times as far as the middle one, and
 * further than a day tour. In December 2026 that was 9 of 25 groups of ski tours with "raid", "haute route" or the like
 * in a title, and none of 46 others.
 */
const FAR = { times: 3, km: 15 };
const KM_PER_LAT = 111;

/** The routes that reach so much further than the others that the map would show little else if they all had to fit. */
export function farRoutes<K>(routes: ReadonlyMap<K, readonly LonLat[]>): ReadonlySet<K> {
  const sizes = [...routes].flatMap(([key, positions]) => {
    // A route with a single waypoint has no size to compare with.
    if (positions.length < 2) {
      return [];
    }
    const [west, south, east, north] = boundsOf(positions);
    return [{ key, km: Math.max(north - south, (east - west) / LON_PER_LAT) * KM_PER_LAT }];
  });
  const middle = sizes.map(({ km }) => km).sort((a, b) => a - b)[Math.floor((sizes.length - 1) / 2)] ?? 0;
  return new Set(sizes.filter(({ km }) => km > middle * FAR.times && km > FAR.km).map(({ key }) => key));
}
