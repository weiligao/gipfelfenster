import type { LonLat } from "./geo";

/** A polygon as GeoJSON coordinates: its outline, then its holes. */
export type Polygon = readonly (readonly (readonly [lon: number, lat: number])[])[];

/** Counts the edges east of the place: an odd number means inside, and a hole's edges count like the outline's. */
export function isInside({ lon, lat }: LonLat, rings: Polygon): boolean {
  let inside = false;
  for (const ring of rings) {
    ring.forEach(([x, y], i) => {
      const [px, py] = ring.at(i - 1) ?? [x, y];
      if (y > lat !== py > lat && lon < ((px - x) * (lat - y)) / (py - y) + x) {
        inside = !inside;
      }
    });
  }
  return inside;
}
