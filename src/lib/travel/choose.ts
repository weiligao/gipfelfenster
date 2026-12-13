/**
 * Picks the connection to show from a stop's Pareto-optimal journeys (see `profile.ts`).
 *
 * Taking simply the earliest arrival can mean leaving an hour earlier to arrive 5 minutes
 * sooner, after a long wait on the way. So, within `TOLERANCE_MINUTES` of the earliest
 * possible arrival, the connection that leaves latest wins. The tolerance is measured from
 * the earliest arrival, never from the previous pick, so it can't creep later.
 */
import type { Journey } from "./profile";

const TOLERANCE_MINUTES = 15;

/** Journeys sorted by departure, filtered by `allowed`, then the tolerance rule. */
function pick(journeys: readonly Journey[], allowed: (journey: Journey) => boolean): Journey | null {
  const candidates = journeys.filter(allowed);
  if (candidates.length === 0) {
    return null;
  }
  const earliest = Math.min(...candidates.map((j) => j.arrival));
  return candidates
    .filter((j) => j.arrival <= earliest + TOLERANCE_MINUTES)
    .reduce((a, b) => (b.departure > a.departure ? b : a));
}

/** The way there: leave home at or after `earliestDeparture`. */
export function chooseOutbound(journeys: readonly Journey[], earliestDeparture: number): Journey | null {
  return pick(journeys, (j) => j.departure >= earliestDeparture);
}

export interface ReturnChoice {
  journey: Journey;
  /** Later connections from the same stop that still get home by the limit. */
  laterOptions: number;
}

/** The way home: leave the stop at or after `readyAt`, be home by `homeBy`. */
export function chooseReturn(journeys: readonly Journey[], readyAt: number, homeBy: number): ReturnChoice | null {
  const fits = (j: Journey): boolean => j.departure >= readyAt && j.arrival <= homeBy;
  const journey = pick(journeys, fits);
  if (journey === null) {
    return null;
  }
  const laterOptions = journeys.filter((j) => fits(j) && j.departure > journey.departure).length;
  return { journey, laterOptions };
}
