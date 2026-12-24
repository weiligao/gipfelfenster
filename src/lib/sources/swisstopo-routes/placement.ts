/**
 * Finds out how a tour runs along its line. The data names a tour's target and its elevation, but not
 * where on the line it is, and some lines are drawn from the target down. So the line's elevations
 * are compared with the target's and with the ascent and descent the source states.
 */

/** How far the line may be from the target's elevation there: the elevation model has a 25 m grid. */
const MAX_TARGET_M = 40;
/** How far the line's ascent or descent may be from the stated one: the larger of both. */
const MAX_CLIMB_DIFFERENCE = 0.15;
const MAX_CLIMB_DIFFERENCE_M = 60;
/** Ups and downs smaller than this don't count: they come from the elevation model. */
const MIN_BUMP_M = 10;

export interface Stated {
  targetM: number;
  ascentM: number;
  descentM: number | null;
}

export type Placement =
  | {
      ok: true;
      /** Whether the line is drawn against the way the tour goes. */
      reversed: boolean;
      /** Up to the target and back the same way, or on past the target to the line's end. */
      shape: "out-and-back" | "through";
      /** The target's vertex, on the line in the tour's direction. */
      targetIndex: number;
      /** Whether the stated ascent and descent fit in one direction only. */
      directed: boolean;
    }
  | { ok: false; reason: "descends-elsewhere" | "line-contradicts" };

export function placeTarget(elevations: readonly number[], stated: Stated): Placement {
  const { targetM, ascentM, descentM } = stated;
  const directions = [false, true].map((reversed) => {
    const profile = reversed ? elevations.toReversed() : elevations;
    return { reversed, profile, ...climbs(profile) };
  });

  const upToTarget = directions.filter(
    ({ profile, up }) => Math.abs((profile.at(-1) ?? NaN) - targetM) <= MAX_TARGET_M && similar(up, ascentM),
  );
  // Some give the descent of the whole tour, others only what goes down on the way up.
  const back = upToTarget.find(
    ({ down }) => descentM === null || similar(descentM, ascentM) || similar(descentM, down),
  );
  if (back) {
    return {
      ok: true,
      reversed: back.reversed,
      shape: "out-and-back",
      targetIndex: elevations.length - 1,
      directed: true,
    };
  }

  const through = directions.filter(
    ({ up, down }) => descentM !== null && similar(up, ascentM) && similar(down, descentM),
  );
  const onward = through[0];
  if (onward) {
    const top = Math.max(...onward.profile);
    if (Math.abs(top - targetM) <= MAX_TARGET_M) {
      return {
        ok: true,
        reversed: onward.reversed,
        shape: "through",
        targetIndex: onward.profile.indexOf(top),
        directed: through.length === 1,
      };
    }
  }
  return { ok: false, reason: upToTarget.length > 0 ? "descends-elsewhere" : "line-contradicts" };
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
