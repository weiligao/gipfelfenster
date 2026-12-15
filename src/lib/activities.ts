import type { TourActivity } from "./tours/tour";

/** From which value on a cause makes the weather "fair" or "poor" (activity profile). */
export interface WeatherLimits {
  /** Precipitation in one half of the window, mm. */
  precipitationMm: { fair: number; poor: number };
  gustKmh: { fair: number; poor: number };
  /** Wind chill at or below, °C. */
  windChillC: { fair: number; poor: number };
}

/** Ski and snowshoe tours need snow: good from `good` cm at every point, fair from `fair`. */
export interface SnowLimits {
  goodFromCm: number;
  fairFromCm: number;
}

/** From which danger level (at the tour's elevation and aspect) the conditions are fair or poor. */
export interface AvalancheLimits {
  fairFrom: number;
  poorFrom: number;
}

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
  /** When the weather during the tour is fair or poor (src/lib/weather/rating.ts). */
  weatherLimits: WeatherLimits;
  /** How much snow the tour needs (src/lib/conditions/rating.ts). */
  snow: SnowLimits;
  /** When the avalanche danger makes the conditions fair or poor; null where it doesn't apply. */
  avalanche: AvalancheLimits | null;
}

const WINTER_DAY_TOUR = {
  travel: { arriveBy: 12 * 60, leaveFrom: 14 * 60, leaveByAfterSunset: 30 },
  weather: { from: 8, split: 12, to: 16 },
  weatherLimits: {
    precipitationMm: { fair: 0.2, poor: 2 },
    gustKmh: { fair: 50, poor: 70 },
    windChillC: { fair: -15, poor: -25 },
  },
  // Levels 1-2 good, 3 fair, 4-5 poor (docs/ROADMAP.md).
  avalanche: { fairFrom: 3, poorFrom: 4 },
} satisfies Omit<ActivityProfile, "snow">;

export const ACTIVITY_PROFILES: Record<TourActivity, ActivityProfile> = {
  skitouring: { ...WINTER_DAY_TOUR, snow: { goodFromCm: 40, fairFromCm: 15 } },
  snowshoeing: { ...WINTER_DAY_TOUR, snow: { goodFromCm: 25, fairFromCm: 10 } },
};
