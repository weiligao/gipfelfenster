import { distanceKm, type LonLat } from "../geo";
import { isInside, type Polygon } from "../polygon";

/** A warning region with its outline. */
export interface RegionShape {
  id: string;
  rings: Polygon;
}

/** SLF's outlines are simplified, so a point near a border can fall into no region: take the nearest within this. */
const NEAREST_WITHIN_KM = 1;

/** Distance from `point` to the segment a–b, in km (flat over a few km, which is all this needs). */
function segmentKm(point: LonLat, a: readonly [number, number], b: readonly [number, number]): number {
  const kx = Math.cos((point.lat * Math.PI) / 180);
  const [ax, ay] = [(a[0] - point.lon) * kx, a[1] - point.lat];
  const [bx, by] = [(b[0] - point.lon) * kx, b[1] - point.lat];
  const [dx, dy] = [bx - ax, by - ay];
  const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy)));
  const nearest = { lon: point.lon + (ax + t * dx) / kx, lat: point.lat + ay + t * dy };
  return distanceKm(point, nearest);
}

function shapeKm(point: LonLat, shape: RegionShape): number {
  let best = Infinity;
  for (const ring of shape.rings) {
    for (let i = 1; i < ring.length; i += 1) {
      const a = ring[i - 1];
      const b = ring[i];
      if (a && b) {
        best = Math.min(best, segmentKm(point, a, b));
      }
    }
  }
  return best;
}

/** The id of the region `point` lies in, or of the nearest within 1 km; null outside them all. */
export function regionAt(point: LonLat, shapes: readonly RegionShape[]): string | null {
  const containing = shapes.find((shape) => isInside(point, shape.rings));
  if (containing) {
    return containing.id;
  }
  let nearest: { id: string; km: number } | null = null;
  for (const shape of shapes) {
    const km = shapeKm(point, shape);
    if (km <= NEAREST_WITHIN_KM && (nearest === null || km < nearest.km)) {
      nearest = { id: shape.id, km };
    }
  }
  return nearest?.id ?? null;
}
