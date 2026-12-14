import type { TourActivity } from "./tours/tour";

/**
 * What differs between activities, in one place (docs/ARCHITECTURE.md, "Activity
 * profiles"): code asks the profile instead of checking for an activity.
 */
export interface ActivityProfile {
  travel: {
    /** Connections there count if they arrive by this time (minutes after midnight). */
    arriveBy: number;
    /**
     * Connections back count if they leave from this time on. Among equally short ones the
     * latest counts, so this only matters when an earlier one is faster: a way back at noon
     * is one hardly anybody takes after a tour, and it would make the travel time short.
     */
    leaveFrom: number;
    /** …and by this many minutes after sunset at the end: you walk while it's light. */
    leaveByAfterSunset: number;
  };
  /**
   * The hours (Swiss time) the weather is judged over, as two halves: [from, split) and
   * [split, to). Rain after `to` doesn't count; the app doesn't estimate when you are where.
   */
  weather: { from: number; split: number; to: number };
}

const WINTER_DAY_TOUR: ActivityProfile = {
  travel: { arriveBy: 12 * 60, leaveFrom: 14 * 60, leaveByAfterSunset: 30 },
  weather: { from: 8, split: 12, to: 16 },
};

export const ACTIVITY_PROFILES: Record<TourActivity, ActivityProfile> = {
  skitouring: WINTER_DAY_TOUR,
  snowshoeing: WINTER_DAY_TOUR,
};
