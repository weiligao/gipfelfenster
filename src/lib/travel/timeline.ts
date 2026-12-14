/**
 * One tour's day by public transport (see docs/ARCHITECTURE.md, "Timeline"): leave home,
 * arrive at the start stop, start 10 minutes later, summit, back at the end stop, the train
 * home. The tour fits the day if a connection gets you home by the limit.
 */
import { chooseOutbound, chooseReturn, type ReturnChoice } from "./choose";
import type { Journey } from "./profile";

/** From getting off at the start stop to setting off on the tour. */
const START_DELAY_MINUTES = 10;

export interface DayLimits {
  /** Earliest departure from home, minutes after midnight. */
  earliestDeparture: number;
  /** Latest arrival home, minutes after midnight. */
  homeBy: number;
}

export interface TourTimes {
  /** Duration including the buffer, in minutes. */
  minutes: number;
  /** Share of it spent going up (0–1). */
  ascentShare: number;
}

export interface Day {
  outbound: Journey;
  /** Setting off on the tour. */
  start: number;
  summit: number;
  /** Back at the end stop. */
  back: number;
  /** The way home, or null if no connection gets you home by the limit. */
  home: ReturnChoice | null;
}

/**
 * The day for one start and end stop, or null without a way there. Without a known
 * duration (`times` null) only the way there is worked out.
 */
export function planDay(
  outbound: readonly Journey[],
  homeward: readonly Journey[],
  times: TourTimes | null,
  limits: DayLimits,
): Day | null {
  const there = chooseOutbound(outbound, limits.earliestDeparture);
  if (there === null) {
    return null;
  }
  const start = there.arrival + START_DELAY_MINUTES;
  if (times === null) {
    return { outbound: there, start, summit: start, back: start, home: null };
  }
  const summit = start + Math.round(times.minutes * times.ascentShare);
  const back = start + times.minutes;
  return { outbound: there, start, summit, back, home: chooseReturn(homeward, back, limits.homeBy) };
}

/** Minutes from leaving home to getting back, or null if the day doesn't work. */
export function travelMinutes(day: Day): number | null {
  if (day.home === null) {
    return null;
  }
  const out = day.outbound.arrival - day.outbound.departure;
  return out + day.home.journey.arrival - day.home.journey.departure;
}

/** Of several possible days (traverses: both directions), the one home earliest. */
export function bestDay<T extends Day>(days: readonly (T | null)[]): T | null {
  let best: T | null = null;
  for (const day of days) {
    if (day === null) {
      continue;
    }
    if (
      best === null ||
      (day.home !== null && (best.home === null || day.home.journey.arrival < best.home.journey.arrival)) ||
      (day.home === null && best.home === null && day.outbound.arrival < best.outbound.arrival)
    ) {
      best = day;
    }
  }
  return best;
}
