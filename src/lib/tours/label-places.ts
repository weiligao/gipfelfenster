import type { LonLat } from "../geo";

type Line = readonly (readonly number[])[];

/** Enough to find a stretch a route has for itself. */
const CANDIDATES = 60;
const COMPARED = 200;
/** Of the lines' whole extent: a label this far from the others is clear of them. */
const CLEAR = 0.12;

/** Up to `count` points of a line, evenly spread. */
function spread(line: Line, count: number): Line {
  const step = Math.max(1, (line.length - 1) / (count - 1));
  return Array.from({ length: Math.min(count, line.length) }, (_, i) => line[Math.round(i * step)] ?? []);
}

/**
 * Where each line's number goes: on a stretch the others don't share, clear of their numbers, and as close to the
 * line's middle as that allows. Lines that share all of the way have their numbers side by side along it.
 */
export function labelPlaces(lines: ReadonlyMap<number, Line>): ReadonlyMap<number, LonLat> {
  const all = [...lines.values()].flat();
  const lats = all.map(([, lat = 0]) => lat);
  const lons = all.map(([lon = 0]) => lon);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  // Degrees of longitude are shorter than those of latitude.
  const narrow = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const clear = CLEAR * Math.hypot((Math.max(...lons) - Math.min(...lons)) * narrow, north - south);
  const apart = ([lon = 0, lat = 0]: readonly number[], points: Line) =>
    points.reduce(
      (least, [x = 0, y = 0]) => Math.min(least, Math.hypot((lon - x) * narrow, lat - y)),
      Number.MAX_VALUE,
    );
  const compared = new Map([...lines].map(([id, line]) => [id, spread(line, COMPARED)]));
  const places = new Map<number, LonLat>();
  for (const [id, line] of lines) {
    const others = [...compared].flatMap(([other, points]) => (other === id ? [] : points));
    const placed = [...places.values()].map(({ lon, lat }) => [lon, lat]);
    const candidates = spread(line, CANDIDATES);
    const middle = (candidates.length - 1) / 2;
    const [best] = candidates
      .map((point, i) => ({
        point,
        score: Math.min(clear, apart(point, others)) + Math.min(clear, apart(point, placed)),
        off: Math.abs(i - middle),
      }))
      .sort((a, b) => b.score - a.score || a.off - b.off);
    if (best) {
      const [lon = 0, lat = 0] = best.point;
      places.set(id, { lon, lat });
    }
  }
  return places;
}
