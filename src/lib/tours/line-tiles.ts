import type { LonLat } from "../geo";
import { toPixels } from "./clusters";

/**
 * The fixed grid in which the map loads the tours' lines: Web Mercator tiles of one zoom level, about 27 km wide, so
 * that visitors ask for the same few addresses and the CDN can answer them.
 */

export interface LineTile {
  x: number;
  y: number;
}

/** A tour's line on the map of all tours. */
export interface TourLine {
  id: number;
  line: [lon: number, lat: number][];
}

export const LINE_TILE_ZOOM = 10;

/** West, south, east, north; the tiles at its edge reach beyond the border. */
const SWITZERLAND = [5.9, 45.75, 10.55, 47.85] as const;

/** One tile has the width of the world at zoom 0. */
const WORLD_PX = toPixels({ lon: 180, lat: 0 }, 0).x;

function tileAt(position: LonLat): LineTile {
  const { x, y } = toPixels(position, LINE_TILE_ZOOM);
  return { x: Math.floor(x / WORLD_PX), y: Math.floor(y / WORLD_PX) };
}

const FIRST = tileAt({ lon: SWITZERLAND[0], lat: SWITZERLAND[3] });
const LAST = tileAt({ lon: SWITZERLAND[2], lat: SWITZERLAND[1] });

/** Whether the grid has this tile. */
export const isLineTile = ({ x, y }: LineTile): boolean => x >= FIRST.x && x <= LAST.x && y >= FIRST.y && y <= LAST.y;

/** The grid's tiles that touch a box: west, south, east, north. */
export function lineTilesIn([west, south, east, north]: readonly [number, number, number, number]): LineTile[] {
  const from = tileAt({ lon: west, lat: north });
  const to = tileAt({ lon: east, lat: south });
  const tiles: LineTile[] = [];
  for (let x = Math.max(from.x, FIRST.x); x <= Math.min(to.x, LAST.x); x += 1) {
    for (let y = Math.max(from.y, FIRST.y); y <= Math.min(to.y, LAST.y); y += 1) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}
