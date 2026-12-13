/**
 * Tour durations with Werner Munter's time formula, as taught by the SAC (see
 * docs/ARCHITECTURE.md, "Duration"). Every duration is labelled "calculated" in the UI.
 *
 * 1 km of horizontal distance and 100 m of ascent or descent are one unit each. The
 * ascent and the descent are each their units divided by a rate (units per hour), then
 * added. Breaks and transitions are not included: the user's buffer covers them.
 */

/**
 * Units per hour, uphill and downhill, per activity. Fixed for everyone: the user's buffer
 * is the one setting. The descents are the faster end of the usual ranges.
 */
const RATES = {
  /** Skinning up 4, skiing down 10 (usual range 8–10). */
  skitouring: { ascent: 4, descent: 10 },
  /** Up 3, down 5 (usual range 4–5). */
  snowshoeing: { ascent: 3, descent: 5 },
} as const;

export interface TourLegs {
  ascentM: number;
  descentM: number;
  /** Horizontal distance up to the top, or 0 if unknown. */
  ascentKm: number;
  /** Horizontal distance from the top down to the end, or 0 if unknown. */
  descentKm: number;
}

/** Hours up and hours down, without breaks. */
function munterHours(legs: TourLegs, activity: keyof typeof RATES): { up: number; down: number } {
  const rates = RATES[activity];
  return {
    up: (legs.ascentKm + legs.ascentM / 100) / rates.ascent,
    down: (legs.descentKm + legs.descentM / 100) / rates.descent,
  };
}

/** Moving time in whole minutes, without breaks. */
export function munterMinutes(legs: TourLegs, activity: keyof typeof RATES): number {
  const { up, down } = munterHours(legs, activity);
  return Math.round((up + down) * 60);
}

/** The ascent's share of the moving time (0–1), to place the summit on the timeline. */
export function ascentShare(legs: TourLegs, activity: keyof typeof RATES): number {
  const { up, down } = munterHours(legs, activity);
  return up + down === 0 ? 0 : up / (up + down);
}

/**
 * A duration plus the user's buffer (breaks, transitions, route finding, snow conditions)
 * in percent, rounded up to the next half hour: the precision the formula deserves.
 * Integer arithmetic, so an exact half hour stays exact (`tours.ts` filters the same way).
 */
export function withBuffer(minutes: number, bufferPercent: number): number {
  return Math.ceil((minutes * (100 + bufferPercent)) / 3000) * 30;
}
