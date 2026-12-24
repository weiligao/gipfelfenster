import { distanceKm, type LonLat } from "../geo";

/**
 * A leg's line on the map, whichever source drew it: made smaller for storage
 * (`simplifyLine`) and read at regular places along it (`samplesAlong`).
 */

/** A vertex of a leg's line. In one line either every vertex has an elevation or none has. */
export interface LinePoint extends LonLat {
  elevationM: number | null;
}

/** How far a stored line may be from the source's, in any direction including up. */
const LINE_TOLERANCE_M = 5;

/**
 * Fills vertices without an elevation in a line where others have one: evenly by distance between
 * the neighbors that have one, at an end the nearest one's. A line without any stays as it is.
 */
export function fillElevations(line: readonly LinePoint[]): LinePoint[] {
  const along = distancesAlong(line);
  const known = line.flatMap(({ elevationM }, i) => (elevationM === null ? [] : [{ at: along[i] ?? 0, elevationM }]));
  return line.map((point, i) => {
    if (point.elevationM !== null) {
      return point;
    }
    const at = along[i] ?? 0;
    const before = known.findLast((other) => other.at <= at);
    const after = known.find((other) => other.at >= at);
    if (!before || !after) {
      return { ...point, elevationM: (before ?? after)?.elevationM ?? null };
    }
    const share = after.at === before.at ? 0 : (at - before.at) / (after.at - before.at);
    return { ...point, elevationM: before.elevationM + share * (after.elevationM - before.elevationM) };
  });
}

/** Each vertex's distance from the start along the line, in kilometers. */
function distancesAlong(line: readonly LonLat[]): number[] {
  let total = 0;
  return line.map((point, i) => {
    const previous = line[i - 1];
    total += previous ? distanceKm(previous, point) : 0;
    return total;
  });
}

type Vector = readonly [number, number, number];

/** Distance from `p` to the segment from `a` to `b`. */
function toSegment(p: Vector, a: Vector, b: Vector): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]] as const;
  const length = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const share = length === 0 ? 0 : Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / length));
  return Math.hypot(ap[0] - share * ab[0], ap[1] - share * ab[1], ap[2] - share * ab[2]);
}

/**
 * The line with only the vertices it needs to stay within `toleranceM` of the original
 * (Douglas-Peucker). Measured in three dimensions, so a straight climb keeps its profile;
 * PostGIS's ST_Simplify ignores the elevation.
 */
export function simplifyLine(line: readonly LinePoint[], toleranceM = LINE_TOLERANCE_M): LinePoint[] {
  const first = line[0];
  if (!first || line.length < 3) {
    return [...line];
  }
  // Meters from the first vertex, flat over a tour's extent.
  const metersPerDegree = (Math.PI / 180) * 6_371_000;
  const metersPerLon = metersPerDegree * Math.cos((first.lat * Math.PI) / 180);
  const vectors = line.map((point): Vector => [
    (point.lon - first.lon) * metersPerLon,
    (point.lat - first.lat) * metersPerDegree,
    point.elevationM ?? 0,
  ]);
  const kept = new Set([0, line.length - 1]);
  const open: [number, number][] = [[0, line.length - 1]];
  for (let range = open.pop(); range; range = open.pop()) {
    const [from, to] = range;
    let farthest = { index: -1, distance: toleranceM };
    for (let i = from + 1; i < to; i += 1) {
      const distance = toSegment(vectors[i] as Vector, vectors[from] as Vector, vectors[to] as Vector);
      if (distance > farthest.distance) {
        farthest = { index: i, distance };
      }
    }
    if (farthest.index >= 0) {
      kept.add(farthest.index);
      open.push([from, farthest.index], [farthest.index, to]);
    }
  }
  return line.filter((_, i) => kept.has(i));
}

/** Places along the line, one every `everyKm` from its start, and its end, with their elevations. */
export function samplesAlong(line: readonly LinePoint[], everyKm: number): LinePoint[] {
  const last = line[line.length - 1];
  if (!last) {
    return [];
  }
  const along = distancesAlong(line);
  const samples: LinePoint[] = [];
  let next = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [a, b] = [line[i - 1] as LinePoint, line[i] as LinePoint];
    const [from, to] = [along[i - 1] ?? 0, along[i] ?? 0];
    for (; next < to; next += everyKm) {
      const share = (next - from) / (to - from);
      const between = (start: number, end: number) => start + share * (end - start);
      samples.push({
        lon: between(a.lon, b.lon),
        lat: between(a.lat, b.lat),
        elevationM: a.elevationM === null || b.elevationM === null ? null : between(a.elevationM, b.elevationM),
      });
    }
  }
  return [...samples, last];
}
