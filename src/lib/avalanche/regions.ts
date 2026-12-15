import { distanceKm, type LonLat } from "../geo";

/** A warning region's outline: GeoJSON polygon rings of [lon, lat], the first the outer one. */
export interface RegionShape {
  id: string;
  rings: readonly (readonly (readonly [number, number])[])[];
}

/** SLF's outlines are simplified, so a point near a border can fall into no region: take the nearest within this. */
const NEAREST_WITHIN_KM = 1;

function inRing(point: LonLat, ring: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i] ?? [0, 0];
    const [xj, yj] = ring[j] ?? [0, 0];
    if (yi > point.lat !== yj > point.lat && point.lon < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function inShape(point: LonLat, shape: RegionShape): boolean {
  const [outer, ...holes] = shape.rings;
  return outer !== undefined && inRing(point, outer) && !holes.some((hole) => inRing(point, hole));
}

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
  const containing = shapes.find((shape) => inShape(point, shape));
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
