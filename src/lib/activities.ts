import type { TourActivity } from "./tours/tour";

/** From which value on a cause is "fair" or "poor". */
export interface Limit {
  fair: number;
  poor: number;
}

/**
 * From which value on a cause makes the weather "fair" or "poor" (activity profile); null
 * where the cause doesn't matter for the activity. A thunderstorm is always poor.
 */
export interface WeatherLimits {
  /** Precipitation in the wettest hour of a half of the window, mm. */
  rainMmH: Limit | null;
  gustKmh: Limit | null;
  /** Wind chill at or below, °C. */
  windChillC: Limit | null;
  /** Whether fog makes the weather fair: it matters where you find your way, not at a crag. */
  fog: boolean;
}

/**
 * Snow on the ground. Ski and snowshoe tours need it: good from `goodFromCm` at every point,
 * fair from `fairFromCm`. On foot or on rock it's a hazard: fair from `fairFromCm` at any
 * point, poor from `poorFromCm`.
 */
export type SnowLimits =
  { kind: "need"; goodFromCm: number; fairFromCm: number } | { kind: "hazard"; fairFromCm: number; poorFromCm: number };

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
  /** How much snow the tour needs or tolerates (src/lib/conditions/rating.ts); null: not rated. */
  snow: SnowLimits | null;
  /** When the avalanche danger makes the conditions fair or poor; null where it doesn't apply. */
  avalanche: AvalancheLimits | null;
}

const DAY_TRAVEL = { arriveBy: 12 * 60, leaveFrom: 14 * 60, leaveByAfterSunset: 30 };
const DAY_WINDOW = { from: 8, split: 12, to: 16 };
// Levels 1-2 good, 3 fair, 4-5 poor (docs/ROADMAP.md).
const AVALANCHE = { fairFrom: 3, poorFrom: 4 };

const WINTER_DAY_TOUR = {
  travel: DAY_TRAVEL,
  weather: DAY_WINDOW,
  weatherLimits: {
    rainMmH: { fair: 0.2, poor: 1 },
    gustKmh: { fair: 50, poor: 70 },
    windChillC: { fair: -15, poor: -25 },
    fog: true,
  },
  avalanche: AVALANCHE,
} satisfies Omit<ActivityProfile, "snow">;

/**
 * The profile of every activity. The limits of the summer and climbing tours are a first
 * set, to be tuned (docs/ROADMAP.md, "Summer and climbing tours").
 */
export const ACTIVITY_PROFILES = {
  skitouring: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 40, fairFromCm: 15 } },
  snowshoeing: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 25, fairFromCm: 10 } },
  hiking: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      rainMmH: { fair: 0.5, poor: 2 },
      gustKmh: { fair: 50, poor: 70 },
      windChillC: { fair: -5, poor: -12 },
      fog: true,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 20 },
    avalanche: null,
  },
  via_ferrata: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // Wet rock and cables are slippery, and exposed sections catch the wind.
    weatherLimits: {
      rainMmH: { fair: 0.2, poor: 1 },
      gustKmh: { fair: 40, poor: 60 },
      windChillC: { fair: -5, poor: -12 },
      fog: true,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 10 },
    avalanche: null,
  },
  mountaineering: {
    travel: DAY_TRAVEL,
    // Alpine tours start at night, and should be down before the afternoon's thunderstorms.
    weather: { from: 4, split: 12, to: 16 },
    weatherLimits: {
      rainMmH: { fair: 0.2, poor: 1 },
      gustKmh: { fair: 50, poor: 70 },
      windChillC: { fair: -15, poor: -25 },
      fog: true,
    },
    // Glaciers and snow fields always have snow; its depth says nothing here.
    snow: null,
    avalanche: AVALANCHE,
  },
  rock_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      rainMmH: { fair: 0.1, poor: 0.5 },
      gustKmh: { fair: 40, poor: 60 },
      windChillC: null,
      fog: false,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 1 },
    avalanche: null,
  },
  ice_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      rainMmH: { fair: 0.5, poor: 2 },
      gustKmh: { fair: 50, poor: 70 },
      windChillC: { fair: -20, poor: -30 },
      fog: false,
    },
    // Icefalls need cold, not snow; many lie in avalanche gullies.
    snow: null,
    avalanche: AVALANCHE,
  },
} satisfies Record<TourActivity, ActivityProfile>;
