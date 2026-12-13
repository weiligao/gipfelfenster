/**
 * Tour durations calculated per activity (see docs/ARCHITECTURE.md, "Duration"). Camptocamp
 * gives no duration in hours, so every duration here is labelled "calculated" in the UI.
 * All results are whole minutes.
 */

/** Ski tours climb about 375 m per hour. */
const SKI_ASCENT_M_PER_H = 375;
/** The ski descent takes about a quarter of the ascent time. */
const SKI_DESCENT_SHARE = 0.25;

/** Hiking time formula: 4 km/h on the flat, 300 m/h up, 500 m/h down. */
const HIKING_KM_PER_H = 4;
const HIKING_ASCENT_M_PER_H = 300;
const HIKING_DESCENT_M_PER_H = 500;
/** Snowshoe tours take 20 % longer than the same tour on foot. */
const SNOWSHOE_FACTOR = 1.2;

/** Margin added for the "fits the day" check: breaks, route finding, snow conditions. */
const BUFFER_FACTOR = 1.3;

/** Ski tour duration (ascent and descent) from the elevation gain in metres. */
export function skiTourMinutes(ascentM: number): number {
  const ascentH = ascentM / SKI_ASCENT_M_PER_H;
  return Math.round(ascentH * (1 + SKI_DESCENT_SHARE) * 60);
}

/**
 * Hiking time in minutes: the horizontal and vertical times are combined as the larger
 * plus half the smaller (the formula the SAC and DIN 33466 use).
 */
function hikingMinutes(ascentM: number, descentM: number, distanceKm: number): number {
  const horizontalH = distanceKm / HIKING_KM_PER_H;
  const verticalH = ascentM / HIKING_ASCENT_M_PER_H + descentM / HIKING_DESCENT_M_PER_H;
  const hours = Math.max(horizontalH, verticalH) + Math.min(horizontalH, verticalH) / 2;
  return hours * 60;
}

/**
 * Snowshoe tour duration: the hiking time plus 20 %. Without a known distance only the
 * elevation counts, which underestimates long flat tours.
 */
export function snowshoeTourMinutes(ascentM: number, descentM: number, distanceKm: number | null): number {
  return Math.round(hikingMinutes(ascentM, descentM, distanceKm ?? 0) * SNOWSHOE_FACTOR);
}

/** A duration with the 30 % buffer used to check whether a tour fits the day. */
export function withBuffer(minutes: number): number {
  return Math.round(minutes * BUFFER_FACTOR);
}
