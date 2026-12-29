import { distanceKm, type LonLat } from "../geo";
import { Grid } from "../grid";
import type { NoticeTour } from "./tour";
import { alongKm, samplesAlong, simplifyLine, type LinePoint } from "../tours/line";

/**
 * Where a tour runs along a line a notice is about, such as a closed trail. It knows nothing of the notice's source.
 * A tour that only crosses the line doesn't count: it has to follow it for a while.
 */

/** How far apart the two lines may be and still be the same trail. */
export const NEAR_KM = 0.025;
/** How far a tour has to follow the line; of a shorter line, most of it. */
export const MIN_SHARED_KM = 0.1;
const MIN_SHARE = 0.8;
/** A line this short is a place, such as a bridge: passing it is enough. */
const PLACE_KM = 0.025;
/** Lines are compared at places this far apart. */
const STEP_KM = 0.01;
/** Two lines of one trail can part for this long, in a bend one of them cuts. */
const MAX_PART_KM = 0.05;

/** A part of a tour's line. */
export interface Stretch {
  /** From the tour's start, along its line. */
  fromKm: number;
  toKm: number;
  /** As GeoJSON coordinates. */
  line: [lon: number, lat: number][];
}

const flat = (line: readonly LonLat[]): LinePoint[] => line.map(({ lon, lat }) => ({ lon, lat, elevationM: null }));

/** Consecutive samples of a tour near one line, and which part of that line they pass. */
interface Run {
  first: number;
  last: number;
  minKm: number;
  maxKm: number;
}

/** The lines notices are about, to compare tours with. */
export class NoticeLines<Key> {
  private readonly grid = new Grid<{ key: Key; atKm: number }>(NEAR_KM);
  private readonly lengths = new Map<Key, number>();

  constructor(lines: Iterable<readonly [Key, readonly LonLat[]]>) {
    for (const [key, line] of lines) {
      const samples = samplesAlong(flat(line), STEP_KM);
      const along = alongKm(samples);
      samples.forEach((place, i) => this.grid.add(place, { key, atKm: along[i] ?? 0 }));
      this.lengths.set(key, along.at(-1) ?? 0);
    }
  }

  /** The lines within reach of a place, each with the nearest place on it. */
  private near(place: LonLat): Map<Key, number> {
    const nearest = new Map<Key, { km: number; atKm: number }>();
    for (const { place: other, value } of this.grid.around(place)) {
      const km = distanceKm(place, other);
      if (km <= NEAR_KM && km < (nearest.get(value.key)?.km ?? Infinity)) {
        nearest.set(value.key, { km, atKm: value.atKm });
      }
    }
    return new Map([...nearest].map(([key, { atKm }]) => [key, atKm]));
  }

  /** The lines a waypoint lies on. */
  at(place: LonLat): Key[] {
    return [...this.near(place).keys()];
  }

  /** The lines a tour runs along, each with the parts of the tour that do. */
  along(tour: readonly LonLat[]): Map<Key, Stretch[]> {
    const samples = samplesAlong(flat(tour), STEP_KM);
    const along = alongKm(samples);
    const runs = new Map<Key, Run[]>();
    samples.forEach((place, i) => {
      for (const [key, atKm] of this.near(place)) {
        const known = runs.get(key) ?? [];
        const run = known.at(-1);
        if (run && (along[i] ?? 0) - (along[run.last] ?? 0) <= MAX_PART_KM) {
          run.last = i;
          run.minKm = Math.min(run.minKm, atKm);
          run.maxKm = Math.max(run.maxKm, atKm);
        } else {
          runs.set(key, [...known, { first: i, last: i, minKm: atKm, maxKm: atKm }]);
        }
      }
    });
    const found = new Map<Key, Stretch[]>();
    for (const [key, all] of runs) {
      const length = this.lengths.get(key) ?? 0;
      const needed = length <= PLACE_KM ? 0 : Math.min(MIN_SHARED_KM, length * MIN_SHARE);
      const stretches = all
        // How much of the notice's line is passed: next to nothing where the tour crosses it.
        .filter(({ minKm, maxKm }) => maxKm - minKm >= needed)
        .map(({ first, last }) => ({
          fromKm: round(along[first] ?? 0, 2),
          toKm: round(along[last] ?? 0, 2),
          line: simplifyLine(samples.slice(first, last + 1)).map(({ lon, lat }): [number, number] => [
            round(lon, 5),
            round(lat, 5),
          ]),
        }));
      if (stretches.length > 0) {
        found.set(key, stretches);
      }
    }
    return found;
  }
}

/** A polygon as GeoJSON coordinates: its outline, then its holes. */
export type Polygon = [lon: number, lat: number][][];

/** A part of a tour inside an area. */
export type Inside = Pick<Stretch, "fromKm" | "toKm">;

/** Which part of a tour is in an area: parts of its line, or without one there the waypoints inside. */
export interface AreaPart {
  parts: Inside[];
  waypoints: string[];
}

type Box = [west: number, south: number, east: number, north: number];

function boxOf(places: readonly LonLat[]): Box {
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { lon, lat } of places) {
    box[0] = Math.min(box[0], lon);
    box[1] = Math.min(box[1], lat);
    box[2] = Math.max(box[2], lon);
    box[3] = Math.max(box[3], lat);
  }
  return box;
}

const overlap = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Counts the edges east of the place: an odd number means inside, and a hole's edges count like the outline's. */
function isInside({ lon, lat }: LonLat, rings: Polygon): boolean {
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

/** The areas notices are about, such as a firing range's danger zones. Crossing one is enough. */
export class NoticeAreas<Key> {
  private readonly areas: { key: Key; rings: Polygon; box: Box }[];

  constructor(areas: Iterable<readonly [Key, readonly Polygon[]]>) {
    this.areas = [...areas].map(([key, polygons]) => {
      const rings = polygons.flat();
      return { key, rings, box: boxOf(rings.flat().map(([lon, lat]) => ({ lon, lat }))) };
    });
  }

  /** The areas a waypoint lies in. */
  at(place: LonLat): Key[] {
    return this.areas.filter(({ rings }) => isInside(place, rings)).map(({ key }) => key);
  }

  /** The areas a tour leads through, each with the parts of the tour inside. */
  along(tour: readonly LonLat[]): Map<Key, Inside[]> {
    const box = boxOf(tour);
    const near = this.areas.filter((area) => overlap(area.box, box));
    const found = new Map<Key, Inside[]>();
    if (near.length === 0) {
      return found;
    }
    const samples = samplesAlong(flat(tour), STEP_KM);
    const along = alongKm(samples);
    for (const { key, rings, box: around } of near) {
      const parts: Inside[] = [];
      samples.forEach((place, i) => {
        if (!overlap(around, boxOf([place])) || !isInside(place, rings)) {
          return;
        }
        const atKm = round(along[i] ?? 0, 2);
        const last = parts.at(-1);
        // A path along the edge goes in and out.
        if (last && atKm - last.toKm <= MAX_PART_KM) {
          last.toKm = atKm;
        } else {
          parts.push({ fromKm: atKm, toKm: atKm });
        }
      });
      if (parts.length > 0) {
        found.set(key, parts);
      }
    }
    return found;
  }

  /** The areas a tour leads through or has a waypoint in, in the order it meets them. */
  on({ line, waypoints }: NoticeTour): ({ key: Key } & AreaPart)[] {
    const found = new Map<Key, AreaPart>();
    this.along(line ?? []).forEach((parts, key) => found.set(key, { parts, waypoints: [] }));
    for (const waypoint of waypoints) {
      for (const key of this.at(waypoint)) {
        const known = found.get(key);
        // The line's kilometers already say where.
        if (!known?.parts.length) {
          found.set(key, { parts: [], waypoints: [...(known?.waypoints ?? []), waypoint.name] });
        }
      }
    }
    return [...found]
      .map(([key, part]) => ({ key, ...part }))
      .sort((a, b) => (a.parts[0]?.fromKm ?? 0) - (b.parts[0]?.fromKm ?? 0));
  }
}

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
