/**
 * Tour durations with Werner Munter's time formula, as taught by the SAC (see
 * docs/ARCHITECTURE.md, "Duration"). Every duration is labelled "calculated" in the UI.
 *
 * 1 km of horizontal distance and 100 m of ascent or descent are one unit each. The
 * ascent and the descent are each their units divided by a rate (units per hour), then
 * added. Breaks and transitions are not included: the user's buffer covers them.
 */

/** Units per hour, uphill and downhill. Munter's rates are meant to be adjusted to one's pace. */
export interface MunterRates {
  ascent: number;
  descent: number;
}

/** Default rates per activity; the descents are the faster end of the usual ranges. */
export const DEFAULT_MUNTER_RATES = {
  /** Skinning up 4, skiing down 10 (usual range 8–10). */
  skitouring: { ascent: 4, descent: 10 },
  /** Up 3, down 5 (usual range 4–5). */
  snowshoeing: { ascent: 3, descent: 5 },
} as const satisfies Record<string, MunterRates>;

export interface TourLegs {
  ascentM: number;
  descentM: number;
  /** Horizontal distance up to the top, or 0 if unknown. */
  ascentKm: number;
  /** Horizontal distance from the top down to the end, or 0 if unknown. */
  descentKm: number;
}

/** Moving time in whole minutes, without breaks. */
export function munterMinutes(legs: TourLegs, rates: MunterRates): number {
  const up = (legs.ascentKm + legs.ascentM / 100) / rates.ascent;
  const down = (legs.descentKm + legs.descentM / 100) / rates.descent;
  return Math.round((up + down) * 60);
}

/**
 * A duration plus the user's buffer (breaks, transitions, route finding, snow conditions)
 * in percent, used to check whether a tour fits the day.
 */
export function withBuffer(minutes: number, bufferPercent: number): number {
  return Math.round(minutes * (1 + bufferPercent / 100));
}
