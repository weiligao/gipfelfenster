/**
 * Finds out how a tour runs along its line. What kind of tour it is follows from the ascent and descent
 * the source states, which are trusted: the same up as down is a round trip, different is one way. The
 * line only tells what the data doesn't: where on it the target is, which way it is drawn, and whether it
 * shows the way down at all. Of the ways along it, the one that fits the stated values best is taken.
 */

/** How far the line may be from the target's elevation there and still reach it. */
const MAX_TARGET_M = 100;
/** How far the elevation model, with its 25 m grid, may be off. */
const MODEL_ERROR_M = 40;
/** How far the line's ascent or descent may be from the stated one and still fit: the larger of both. */
const MAX_CLIMB_DIFFERENCE = 0.15;
const MAX_CLIMB_DIFFERENCE_M = 60;
/**
 * How much worse the way to a hut may fit than the way from it. Of 263 hut tours in December 2026, four that
 * go there fitted up to 39 m worse; for those that leave it, the way there was at least 1,476 m off.
 */
const HUT_MARGIN_M = 100;
/** Ups and downs smaller than this don't count: they come from the elevation model. */
const MIN_BUMP_M = 10;
/** A line that ends this close to its start is a loop; farther apart when the source states as much up as down. */
const MAX_LOOP_GAP_M = 200;
const MAX_EVEN_LOOP_GAP_M = 500;
/** And its ends this close for its length: some lines show only the last few hundred meters. */
const MAX_LOOP_GAP_SHARE = 0.25;

export interface Stated {
  targetM: number;
  /** A tour can end at a hut, but not on a summit. */
  isHut: boolean;
  /** Null: the route is a descent. */
  ascentM: number | null;
  /** Null: not stated, back the same way. */
  descentM: number | null;
}

/** Where the target is on the line by its official place, which its elevation alone can miss. */
export interface OfficialTarget {
  /** The vertex nearest to it. */
  index: number;
  /** Whether the line starts or ends there. */
  atStart: boolean;
  atEnd: boolean;
}

/**
 * - `out-and-back`: up to the line's end and back the same way.
 * - `loop`: along the line, back to its start.
 * - `through`: along the line, to its other end.
 * - `way-there`: up to the line's end; the way down goes elsewhere and isn't drawn.
 */
type Shape = "out-and-back" | "loop" | "through" | "way-there";

export interface Placement {
  shape: Shape;
  /** Whether the line is drawn against the way the tour goes. */
  reversed: boolean;
  /** The target's vertex, on the line in the tour's direction; the highest one if the line doesn't reach it. */
  targetIndex: number;
  /** Whether the line comes near the target's elevation. */
  reachesTarget: boolean;
  /** How far the line's ascent and descent are from the stated ones, in meters; 0 when they fit. */
  difference: number;
}

/** A line's length and how far its ends are apart. */
export interface Extent {
  lengthM: number;
  gapM: number;
}

/** Places the tour on a line with these elevations; the target by its elevation where `official` is null. */
export function placeTarget(
  elevations: readonly number[],
  { lengthM, gapM }: Extent,
  stated: Stated,
  official: OfficialTarget | null,
): Placement {
  const { targetM, isHut, ascentM, descentM } = stated;
  const reachesTarget =
    official !== null || elevations.some((elevationM) => Math.abs(elevationM - targetM) <= MAX_TARGET_M);
  const goalM = reachesTarget ? targetM : Math.max(...elevations);
  const isDescent = ascentM === null;
  const isEven = !isDescent && (descentM === null || descentM === ascentM);
  const isLoop = gapM <= (isEven ? MAX_EVEN_LOOP_GAP_M : MAX_LOOP_GAP_M) && gapM <= MAX_LOOP_GAP_SHARE * lengthM;

  /** How far these meters up and down are from the stated ones. */
  const off = (up: number, down: number) => {
    const [offUp, offDown] = [Math.abs(up - (ascentM ?? 0)), descentM === null ? 0 : Math.abs(down - descentM)];
    const fits = similar(up, ascentM ?? 0) && (descentM === null || similar(down, descentM));
    return fits ? 0 : offUp + offDown;
  };

  const ways = [false, true].flatMap((reversed): Placement[] => {
    const profile = reversed ? elevations.toReversed() : elevations;
    const { up, down } = climbs(profile);
    const fromGoal = (end: number | undefined) => Math.abs((end ?? NaN) - goalM);
    const fromEnd = fromGoal(profile.at(-1));
    // From a lift to a hut, both ends can be near the target's elevation: the closer one is the target.
    const endsAtTarget = official
      ? official[reversed ? "atStart" : "atEnd"]
      : fromEnd <= MAX_TARGET_M && (fromEnd <= MODEL_ERROR_M || fromEnd <= fromGoal(profile[0]));
    // Some lines end at their top, though it isn't at the target's elevation.
    const officialIndex = official && (reversed ? profile.length - 1 - official.index : official.index);
    const isTop = (index: number) => (profile[index] ?? NaN) >= Math.max(...profile) - MODEL_ERROR_M;
    const endsAtTop = isTop(profile.length - 1) && (isEven || officialIndex === null || isTop(officialIndex));
    const once = {
      shape: isLoop ? ("loop" as const) : ("through" as const),
      reversed,
      targetIndex: officialIndex ?? closestTo(profile, goalM),
      reachesTarget,
      difference: off(up, down),
    };
    if (isLoop || isDescent || (!endsAtTarget && !endsAtTop)) {
      return [once];
    }
    const there = { reversed, targetIndex: endsAtTarget ? profile.length - 1 : once.targetIndex, reachesTarget };
    if (isEven) {
      // The source counts the way up twice, or what goes up and down on the whole tour.
      return [{ ...there, shape: "out-and-back", difference: Math.min(off(up, up), off(up + down, up + down)) }];
    }
    if (isHut && endsAtTarget) {
      return [{ ...once, targetIndex: there.targetIndex }];
    }
    // The stated descent is the undrawn way down's, or only what goes down on the way up.
    return [{ ...there, shape: "way-there", difference: Math.min(off(up, up), off(up, down)) }];
  });
  // A line that ends at the target isn't a traverse when the source states as much up as down.
  const back = ways.filter(({ shape }) => shape === "out-and-back");
  // A tour to a hut ends there, unless only the way out fits: from another hut both can be about as high.
  const misfit = ({ difference, targetIndex }: Placement) =>
    difference - (isHut && targetIndex === elevations.length - 1 ? HUT_MARGIN_M : 0);
  // Where both directions fit, the tour ends as much higher or lower than it starts as stated.
  const statedRise = (ascentM ?? 0) - (descentM ?? 0);
  const drawnRise = (elevations.at(-1) ?? NaN) - (elevations[0] ?? NaN);
  const offRise = ({ reversed }: Placement) =>
    isEven ? 0 : Math.abs((reversed ? -drawnRise : drawnRise) - statedRise);
  const [best] = (back.length > 0 ? back : ways).toSorted((a, b) => misfit(a) - misfit(b) || offRise(a) - offRise(b));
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
