/**
 * Finds out how a tour runs along its line. The data names a tour's target and its elevation, but not
 * where on the line it is, and some lines are drawn from the target down. So the line's ups and downs are
 * compared with the ascent and descent the source states, and the way that fits them best is taken.
 * Where they don't fit, the line decides: it is what the map shows.
 */

/** How far the line may be from the target's elevation there and still reach it. */
const MAX_TARGET_M = 100;
/** How far the elevation model, with its 25 m grid, may be off. */
const MODEL_ERROR_M = 40;
/** How far the line's ascent or descent may be from the stated one: the larger of both. */
const MAX_CLIMB_DIFFERENCE = 0.15;
const MAX_CLIMB_DIFFERENCE_M = 60;
/** Ups and downs smaller than this don't count: they come from the elevation model. */
const MIN_BUMP_M = 10;

export interface Stated {
  targetM: number;
  ascentM: number | null;
  descentM: number | null;
}

export interface Placement {
  /** How far the line's ascent and descent are from the stated ones, in meters; 0 when they fit. */
  difference: number;
  /** Whether the line is drawn against the way the tour goes. */
  reversed: boolean;
  /** Up to the line's end and back the same way, or once along the line. */
  shape: "out-and-back" | "through";
  /** The target's vertex, on the line in the tour's direction; the highest one if the line doesn't reach it. */
  targetIndex: number;
  /** Whether the line comes near the target's elevation. */
  reachesTarget: boolean;
  /** Whether the tour goes in this direction only: the other one would climb more or less. */
  directed: boolean;
  /** The whole tour's ascent and descent along the line, there and back. */
  ascentM: number;
  descentM: number;
  /** Whether the stated ascent and descent fit the line. */
  fits: boolean;
}

export function placeTarget(elevations: readonly number[], stated: Stated): Placement {
  const { targetM, ascentM, descentM } = stated;
  const reachesTarget = elevations.some((elevationM) => Math.abs(elevationM - targetM) <= MAX_TARGET_M);
  const goalM = reachesTarget ? targetM : Math.max(...elevations);
  /** Without a stated ascent, the route is a descent. */
  const off = (up: number, down: number) =>
    Math.abs(up - (ascentM ?? 0)) + (descentM === null ? 0 : Math.abs(down - descentM));

  const ways = [false, true].flatMap((reversed) => {
    const profile = reversed ? elevations.toReversed() : elevations;
    const { up, down } = climbs(profile);
    const total = up + down;
    const fitsUp = ascentM !== null && similar(up, ascentM);
    const fitsBackwards = ascentM !== null && descentM !== null && similar(down, ascentM) && similar(up, descentM);
    const fits = fitsUp && descentM !== null && similar(down, descentM);
    const once = {
      difference: fits ? 0 : off(up, down),
      reversed,
      shape: "through" as const,
      targetIndex: closestTo(profile, goalM),
      reachesTarget,
      directed: fits ? !fitsBackwards : !similar(up, down),
      ascentM: up,
      descentM: down,
      fits,
    };
    const fromGoal = (end: number | undefined) => Math.abs((end ?? NaN) - goalM);
    const fromEnd = fromGoal(profile.at(-1));
    // From a lift to a hut, both ends can be near the target's elevation: the closer one is the target.
    const endsAtTarget = fromEnd <= MAX_TARGET_M && (fromEnd <= MODEL_ERROR_M || fromEnd <= fromGoal(profile[0]));
    // Some lines end at their top, though it isn't at the target's elevation.
    const endsAtTop = (profile.at(-1) ?? NaN) >= Math.max(...profile) - MODEL_ERROR_M;
    if (!endsAtTarget && !endsAtTop) {
      return [once];
    }
    const fitsBack =
      endsAtTarget && fitsUp && (descentM === null || similar(descentM, ascentM) || similar(descentM, down));
    const outAndBack = {
      // The source gives the way up, twice or with what goes down on it, or the whole tour.
      difference: fitsBack ? 0 : Math.min(off(up, up), off(total, total), endsAtTarget ? off(up, down) : Infinity),
      reversed,
      shape: "out-and-back" as const,
      targetIndex: endsAtTarget ? profile.length - 1 : closestTo(profile, goalM),
      reachesTarget,
      directed: true,
      ascentM: total,
      descentM: total,
      fits: fitsBack,
    };
    return [outAndBack, once];
  });
  // On equal fit out and back, as there is no other way down on the map, and otherwise as drawn.
  const [best] = ways.toSorted(
    (a, b) => a.difference - b.difference || Number(b.shape === "out-and-back") - Number(a.shape === "out-and-back"),
  );
  if (!best) {
    throw new Error("No way along the line");
  }
  return best;
}

/** The highest place when it is near `goalM`, otherwise the one closest to it. */
export function closestTo(profile: readonly number[], goalM: number): number {
  const top = Math.max(...profile);
  const distances = profile.map((elevationM) => Math.abs(elevationM - goalM));
  return Math.abs(top - goalM) <= MAX_TARGET_M ? profile.indexOf(top) : distances.indexOf(Math.min(...distances));
}

const similar = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(MAX_CLIMB_DIFFERENCE_M, MAX_CLIMB_DIFFERENCE * Math.max(a, b));

/** The meters up and down along a profile, without its small bumps. */
function climbs(profile: readonly number[]): { up: number; down: number } {
  let [up, down] = [0, 0];
  let from = profile[0] ?? 0;
  for (const elevation of profile) {
    const change = elevation - from;
    if (Math.abs(change) >= MIN_BUMP_M) {
      up += Math.max(change, 0);
      down += Math.max(-change, 0);
      from = elevation;
    }
  }
  return { up, down };
}
