import type { LonLat } from "../geo";
import { boundsOf } from "./clusters";

export type Box = [west: number, south: number, east: number, north: number];

/** A degree of latitude is about 1.5 times as long as one of longitude here. */
const LON_PER_LAT = 1.5;

/** The longer side of a box, in degrees of latitude. */
const sizeOf = ([west, south, east, north]: Box) => Math.max(north - south, (east - west) / LON_PER_LAT);

/** `box` with half its size more on each side: what leads further away would make the tour itself too small. */
export function around(box: Box): Box {
  const [west, south, east, north] = box;
  const lat = sizeOf(box) / 2;
  return [west - lat * LON_PER_LAT, south - lat, east + lat * LON_PER_LAT, north + lat];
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
  const sizes = [...routes].flatMap(([key, positions]) =>
    // A route with a single waypoint has no size to compare with.
    positions.length > 1 ? [{ key, size: sizeOf(boundsOf(positions)) }] : [],
  );
  const middle = sizes.map(({ size }) => size).sort((a, b) => a - b)[Math.floor((sizes.length - 1) / 2)] ?? 0;
  return new Set(
    sizes.filter(({ size }) => size > middle * FAR.times && size * KM_PER_LAT > FAR.km).map(({ key }) => key),
  );
}
