/**
 * The times of day the nightly run computes journeys for (`src/server/travel/run.ts`), and
 * which journeys joined at a hub keep (`join.ts`), so both cover the same day.
 */

/** Leaving home from 04:00 to 12:00. */
export const OUT_WINDOW = { from: 4 * 60, to: 12 * 60 };
/** Getting home from 10:00 to 01:00 the next night. */
export const BACK_WINDOW = { from: 10 * 60, to: 25 * 60 };
/** Legs from a stop to a hub arrive in time for the hub's journeys out, which leave in `OUT_WINDOW`. */
export const TO_HUB_WINDOW = { ...OUT_WINDOW };
/**
 * Legs home leave the hub from 14:00 only, which saves a third of their storage: someone
 * back at the hub earlier is offered the first leg after 14:00, too late but never a
 * connection that doesn't exist.
 */
export const FROM_HUB_WINDOW = { from: 14 * 60, to: BACK_WINDOW.to };
