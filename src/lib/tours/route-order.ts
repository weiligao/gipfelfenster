import type { LonLat } from "../geo";

/**
 * The order one does a leg's waypoints in. Sources list them without an order (Camptocamp
 * does): along the leg's line where it has one (`orderAlongLine`), otherwise the shortest way
 * through them (`orderByDistance`), an estimate.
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
  elevationM: number | null;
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

/** How far the difference between a tour's ends may be from the one its ascent and descent state: the larger of both. */
const MAX_RISE_DIFFERENCE_M = 150;
const MAX_RISE_DIFFERENCE = 0.4;

const fitsRise = (rise: number, stated: number) =>
  Math.abs(rise - stated) <= Math.max(MAX_RISE_DIFFERENCE_M, MAX_RISE_DIFFERENCE * Math.abs(stated));

/** A tour's stated ascent and descent. */
interface Climb {
  ascentM: number | null;
  descentM: number | null;
}

/**
 * Whether a traverse goes the other way than `order`: its last place is as much higher than its first as
 * its stated ascent is less than its descent. Camptocamp's lines are drawn, and its access points listed,
 * from either end: of 550 traverses that tell it, 170 were the wrong way round (December 2026). Null when the values don't tell.
 */
export function isBackwards(
  order: readonly string[],
  places: readonly Place[],
  { ascentM, descentM }: Climb,
): boolean | null {
  const elevationOf = (id: string | undefined) =>
    places.find(({ externalId }) => externalId === id)?.elevationM ?? null;
  const [first, last] = [elevationOf(order[0]), elevationOf(order.at(-1))];
  if (first === null || last === null || ascentM === null || descentM === null) {
    return null;
  }
  const stated = ascentM - descentM;
  const [fits, fitsReversed] = [fitsRise(last - first, stated), fitsRise(first - last, stated)];
  return fits === fitsReversed ? null : fitsReversed;
}

/** Above this many waypoints between the ends, trying every order takes too long: nearest first. */
const MAX_PERMUTED = 7;
/** Orders this close to the shortest count as equally short: elevation decides between them. */
const NEAR_SHORTEST = (shortest: number) => shortest * 1.02 + 100;

function* permutations<T>(items: readonly T[]): Generator<T[]> {
  if (items.length <= 1) {
    yield [...items];
    return;
  }
  for (const [i, item] of items.entries()) {
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)])) {
      yield [item, ...rest];
    }
  }
}

/** The way from the first place through the others in turn, in meters. */
function lengthOf(path: readonly Place[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    total += metersBetween((path[i - 1] as Place).position, (path[i] as Place).position);
  }
  return total;
}

/** The climb that goes the wrong way: down before the highest place, up after it, in meters. */
function wastedClimb(path: readonly Place[]): number {
  const elevations = path.map((place) => place.elevationM);
  const top = elevations.indexOf(Math.max(...elevations.map((elevation) => elevation ?? -Infinity)));
  let wasted = 0;
  for (let i = 1; i < path.length; i += 1) {
    const [from, to] = [elevations[i - 1], elevations[i]];
    if (from !== null && from !== undefined && to !== null && to !== undefined) {
      wasted += i <= top ? Math.max(0, from - to) : Math.max(0, to - from);
    }
  }
  return wasted;
}

/** Nearest first from `start`, for legs with too many waypoints to try every order. */
function nearestFirst(start: Place, others: readonly Place[]): Place[] {
  const path: Place[] = [];
  const left = [...others];
  let at = start;
  while (left.length > 0) {
    const distances = left.map((place) => metersBetween(at.position, place.position));
    const [next] = left.splice(distances.indexOf(Math.min(...distances)), 1);
    path.push(next as Place);
    at = next as Place;
  }
  return path;
}

/** A way through a leg's places, with what comes before and after the part whose order is open. */
interface Way {
  path: Place[];
  /** In meters, on a round trip with the way back to the start. */
  length: number;
  wasted: number;
  /** The first place after the fixed start, in meters of elevation. */
  first: number;
}

/** The ways from the places in `head` through those `between` to `end`, or back to the start without one. */
function waysThrough(head: readonly [Place, ...Place[]], between: readonly Place[], end: Place | null): Way[] {
  const [start] = head;
  const orders = between.length > MAX_PERMUTED ? [nearestFirst(start, between)] : [...permutations(between)];
  return orders.map((order) => {
    const path = [...head, ...order, ...(end ? [end] : [])];
    return {
      path,
      length: lengthOf(end ? path : [...path, start]),
      wasted: wastedClimb(path),
      first: order[0]?.elevationM ?? Infinity,
    };
  });
}

/** What a source says about the order of a traverse's places. */
interface OrderHints extends Climb {
  /** The external IDs of the access points its title says it starts at, and ends at; empty where it doesn't. */
  starts: readonly string[];
  finishes: readonly string[];
  /** Those its title names without saying which end they are: they count where it says neither. */
  namedEnds: readonly string[];
  /** Places it names in their order, by external ID: as many as can be are followed, the first ones first. */
  chains: readonly (readonly string[])[];
}

/** Whether a way passes the places of `chain` in their order; `either`: or all of them the other way round. */
function follows(path: readonly Place[], chain: readonly string[], either: boolean): boolean {
  const at = chain.map((id) => path.findIndex(({ externalId }) => externalId === id));
  const steps = at.slice(1).map((index, i) => index - (at[i] ?? index));
  return steps.every((step) => step >= 0) || (either && steps.every((step) => step <= 0));
}

/**
 * The pairs of access points a traverse can go between: those with the most ends the title names, and of these the
 * ones as far apart in elevation as its stated ascent and descent, if any are: the closest, and those about as close.
 * Where the title doesn't say which end is the start, each pair comes once, in the order listed, and may fit either way
 * round.
 */
function endPairs(access: readonly Place[], hints: OrderHints): [Place, Place][] {
  const { ascentM, descentM, starts, finishes, namedEnds } = hints;
  const has = (ids: readonly string[], { externalId }: Place) => (ids.includes(externalId) ? 1 : 0);
  const directed = access.some((place) => has(starts, place) || has(finishes, place));
  const pairs = access.flatMap((from, i) =>
    access.filter((_, j) => (directed ? j !== i : j > i)).map((to): [Place, Place] => [from, to]),
  );
  const namedIn = ([from, to]: [Place, Place]) =>
    directed ? has(starts, from) + has(finishes, to) : has(namedEnds, from) + has(namedEnds, to);
  const most = Math.max(...pairs.map(namedIn));
  const named = pairs.filter((pair) => namedIn(pair) === most);
  if (ascentM === null || descentM === null) {
    return named;
  }
  const stated = ascentM - descentM;
  const fitting = named.flatMap((pair) => {
    const [{ elevationM: from }, { elevationM: to }] = pair;
    if (from === null || to === null) {
      return [];
    }
    const rises = (directed ? [to - from] : [to - from, from - to]).filter((rise) => fitsRise(rise, stated));
    return rises.length > 0 ? [{ pair, miss: Math.min(...rises.map((rise) => Math.abs(rise - stated))) }] : [];
  });
  const closest = Math.min(...fitting.map(({ miss }) => miss));
  const closestFitting = fitting.filter(({ miss }) => miss <= closest + MAX_RISE_DIFFERENCE_M);
  return closestFitting.length > 0 ? closestFitting.map(({ pair }) => pair) : named;
}

/**
 * An estimate of the order for a leg without a line: the shortest straight way through its
 * waypoints, on a round trip from its first access point and back to it, on a traverse from one
 * access point to another. Which two are a traverse's ends isn't known with more than two, as
 * Camptocamp lists them in no order: every pair that fits `hints` is tried (`endPairs`), and
 * the way follows the places the source names in their order. Among
 * ways about as short, the one that climbs the least the wrong way (down before the top, up after
 * it), then the one that reaches a lower place first: on the way up, a hut before the summit. A
 * round trip's other access points, other places to start, come right after the first. Null with
 * fewer than two places.
 */
export function orderByDistance(
  places: readonly Place[],
  routeType: "round-trip" | "traverse",
  hints: OrderHints,
): string[] | null {
  const access = places.filter((place) => place.access);
  const [start, ...others] = access;
  if (!start || places.length < 2) {
    return null;
  }
  const all =
    routeType === "traverse" && others.length > 0
      ? endPairs(access, hints).flatMap(([from, to]) =>
          waysThrough(
            [from],
            places.filter((place) => place !== from && place !== to),
            to,
          ),
        )
      : waysThrough(
          [start, ...others],
          places.filter((place) => !place.access),
          null,
        );
  const ways = hints.chains.reduce((left, chain) => {
    const following = left.filter(({ path }) => follows(path, chain, others.length > 0));
    return following.length > 0 ? following : left;
  }, all);
  const shortest = ways.reduce((least, { length }) => Math.min(least, length), Infinity);
  const [best] = ways
    .filter(({ length }) => length <= NEAR_SHORTEST(shortest))
    .sort((a, b) => a.wasted - b.wasted || a.first - b.first || a.length - b.length);
  return best?.path.map((place) => place.externalId) ?? null;
}
