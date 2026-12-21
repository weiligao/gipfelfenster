import type { LonLat } from "../geo";

/**
 * The order of a leg's waypoints along its line, as the source draws it: the order one does
 * the tour in. Sources list waypoints without an order (Camptocamp does), and only some legs
 * have a line, so this is null where it can't be known.
 */

/**
 * A waypoint farther than this from the line isn't on it, and the order isn't known. An access
 * point may lie farther: lines often start at the stop or the parking lot, not at the waypoint
 * (in a sample route, 1 km away).
 */
const MAX_OFF_LINE_M = 500;
const MAX_ACCESS_OFF_LINE_M = 1500;
/**
 * A waypoint counts where the line first comes within this much of its nearest approach: a
 * summit of an out-and-back route on the way up, a hut a few meters off the line where it passes.
 */
const NEAR_FACTOR = 1.5;
const NEAR_SLACK_M = 50;

interface Place {
  externalId: string;
  position: LonLat;
  /** An access point: where a tour starts or ends. */
  access: boolean;
}

/** Distance in meters, flat over a few kilometers: good enough to compare points near a line. */
function metersBetween(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/** Where along `line` each place first comes near, or null when one lies off the line. */
function indexes(places: readonly Place[], line: readonly LonLat[]): number[] | null {
  const result: number[] = [];
  for (const place of places) {
    const distances = line.map((vertex) => metersBetween(place.position, vertex));
    const nearest = Math.min(...distances);
    if (nearest > (place.access ? MAX_ACCESS_OFF_LINE_M : MAX_OFF_LINE_M)) {
      return null;
    }
    result.push(distances.findIndex((distance) => distance <= nearest * NEAR_FACTOR + NEAR_SLACK_M));
  }
  return result;
}

/**
 * The places' external IDs in the order the line passes them, or null with fewer than two
 * places, without a line, or when a place lies off it. A line drawn from the far end (the
 * first place it passes isn't an access point, but would be the other way round) is read
 * backwards.
 */
export function orderAlongLine(places: readonly Place[], line: readonly LonLat[]): string[] | null {
  if (places.length < 2 || line.length < 2) {
    return null;
  }
  const order = (vertices: readonly LonLat[]) => {
    const at = indexes(places, vertices);
    return at && places.map((place, i) => ({ place, at: at[i] ?? 0 })).sort((a, b) => a.at - b.at);
  };
  const forward = order(line);
  if (!forward) {
    return null;
  }
  if (!forward[0]?.place.access) {
    const backward = order([...line].reverse());
    if (backward?.[0]?.place.access) {
      return backward.map(({ place }) => place.externalId);
    }
  }
  return forward.map(({ place }) => place.externalId);
}
