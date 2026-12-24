import type { LonLat } from "../geo";
import { alongKm, type LinePoint } from "./line";

/** A high point has at least this much climb before it and descent after it, in meters. */
export const MIN_CLIMB_M = 200;
/** The highest place counts too when it is at least this much above both ends and every high point, in meters. */
export const MIN_ABOVE_M = 50;

export interface HighPoint {
  /** Distance along the line from its start, in whole kilometers. */
  km: number;
  position: LonLat;
  elevationM: number;
}

/**
 * The high points of a line with elevations, for sources that give a line but no summits or
 * passes: the highest place of each climb of at least `MIN_CLIMB_M` that is followed by a descent as
 * long, and the highest place of all when it lies `MIN_ABOVE_M` above those and both ends (a gentle
 * climb, or one with little descent after it). Smaller bumps don't count. None on a ride that only goes down.
 */
export function highPoints(line: readonly LinePoint[]): HighPoint[] {
  const along = alongKm(line);
  const points: HighPoint[] = [];
  let low = Infinity;
  let top: HighPoint | null = null;
  let highest: HighPoint | null = null;
  for (const [i, { lon, lat, elevationM }] of line.entries()) {
    if (elevationM === null) {
      return [];
    }
    low = Math.min(low, elevationM);
    const here = { km: Math.round(along[i] ?? 0), position: { lon, lat }, elevationM };
    if (highest === null || elevationM > highest.elevationM) {
      highest = here;
    }
    if (top === null ? elevationM - low >= MIN_CLIMB_M : elevationM > top.elevationM) {
      top = here;
    } else if (top !== null && top.elevationM - elevationM >= MIN_CLIMB_M) {
      points.push(top);
      top = null;
      low = elevationM;
    }
  }
  const known = [line[0], line.at(-1), ...points].map((place) => place?.elevationM ?? -Infinity);
  if (highest !== null && highest.elevationM >= Math.max(...known) + MIN_ABOVE_M) {
    points.push(highest);
    points.sort((a, b) => a.km - b.km);
  }
  return points;
}
