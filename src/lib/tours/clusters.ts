import type { LonLat } from "../geo";

/** Markers close to each other on the map, shown as one. */
export interface Cluster<T> {
  /** In the middle of its markers; a single marker's own position. */
  position: LonLat;
  markers: [T, ...T[]];
}

/** The world's width in pixels at zoom 0, as MapLibre counts zoom levels. */
const WORLD_PX = 512;

/** A position in Web Mercator pixels at `zoom`. */
export function toPixels({ lon, lat }: LonLat, zoom: number): { x: number; y: number } {
  const size = WORLD_PX * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: (lon / 360 + 0.5) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
}

/**
 * Groups markers that would lie within `radiusPx` of each other at `zoom`, so that each can be read
 * and hit on its own. A marker joins the first group it is close to, so the order decides ties and
 * the same markers always give the same groups.
 */
export function clusterMarkers<T extends { position: LonLat }>(
  markers: readonly T[],
  zoom: number,
  radiusPx: number,
): Cluster<T>[] {
  const groups: { x: number; y: number; markers: [T, ...T[]] }[] = [];
  // Groups by the grid cell of their first marker: only the cells around a marker can hold a close one.
  const cells = new Map<string, typeof groups>();
  for (const marker of markers) {
    const { x, y } = toPixels(marker.position, zoom);
    const [column, row] = [Math.floor(x / radiusPx), Math.floor(y / radiusPx)];
    const near = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dy) => cells.get(`${column + dx}|${row + dy}`) ?? []))
      .find((group) => Math.hypot(group.x - x, group.y - y) < radiusPx);
    if (near) {
      near.markers.push(marker);
      continue;
    }
    const group: (typeof groups)[number] = { x, y, markers: [marker] };
    groups.push(group);
    const key = `${column}|${row}`;
    cells.set(key, [...(cells.get(key) ?? []), group]);
  }
  return groups.map(({ markers: members }) => {
    const mean = (of: (position: LonLat) => number) =>
      members.reduce((sum, member) => sum + of(member.position), 0) / members.length;
    return { position: { lon: mean((p) => p.lon), lat: mean((p) => p.lat) }, markers: members };
  });
}

/** The box around positions: west, south, east, north. */
export function boundsOf(positions: readonly LonLat[]): [number, number, number, number] {
  const lons = positions.map((position) => position.lon);
  const lats = positions.map((position) => position.lat);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}
