import type { TourActivity } from "./tours/tour";

/** From which value on a cause is "fair" or "poor". */
export interface Limit {
  fair: number;
  poor: number;
}

/**
 * From which value on a cause makes the weather "fair" or "poor" (activity profile); null
 * where the cause doesn't matter for the activity. Any precipitation makes the weather fair at
 * best (`rainMmH.fair` is 0 for every activity); on rock, ice, via ferratas and alpine tours it
 * is poor (`rainMmH.poor` 0, as values come in 0.1 mm steps).
 */
export interface WeatherLimits {
  /**
   * Whether thunderstorms count: a likely one makes the weather poor, a possible one (any
   * lightning potential) fair. In summer, not on winter tours.
   */
  thunderstorm: boolean;
  /** Precipitation (rain or snow) in the wettest hour of a half of the window, mm. */
  rainMmH: Limit | null;
  /**
   * The strongest gust above, km/h. Walking guides: balance suffers from 40 km/h, walking is
   * dangerous on exposed ground from 60; on cables, rock and ice, sooner.
   */
  gustKmh: Limit | null;
  /**
   * Wind chill (the wind chill index) at or below, °C. Environment Canada: from −10 a risk of
   * frostbite on long exposure, from −28 bare skin can freeze in 10 to 30 minutes.
   */
  windChillC: Limit | null;
  /** Whether fog makes the weather fair: it matters where you find your way, not at a crag. */
  fog: boolean;
  /** The warmest hour above, °C: heat on summer tours below the high mountains. */
  heatC: Limit | null;
}

/**
 * Snow on the ground. Ski and snowshoe tours need it: good from `goodFromCm` at every point,
 * fair from `fairFromCm`. On foot or on rock it's a hazard: fair from `fairFromCm` at any
 * point, poor from `poorFromCm`.
 */
export type SnowLimits =
  { kind: "need"; goodFromCm: number; fairFromCm: number } | { kind: "hazard"; fairFromCm: number; poorFromCm: number };

/**
 * Rock, trails and roots still wet from the rain before the window: the rain of the 24 hours
 * before, plus half the rain of the 24 hours before those, fair from `fairFromMm` at any point,
 * poor from `poorFromMm`. How fast the ground dries (sun, wind, aspect) isn't known, so these
 * are cautious.
 */
export interface WetGroundLimits {
  fairFromMm: number;
  poorFromMm: number;
}

/**
 * A temperature that makes the conditions fair from `fairFromC` (°C, rounded to 1 °C) and poor
 * from `poorFromC`: for the refreeze, the coldest hour of the night at the tour's highest point;
 * for the cold spell, the warmest hour of the 72 hours before, at the icefall.
 */
export interface TemperatureLimits {
  fairFromC: number;
  poorFromC: number;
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
  /** How much snow the tour needs or tolerates (src/lib/conditions/rating.ts); null: not rated. */
  snow: SnowLimits | null;
  /** When the avalanche danger makes the conditions fair or poor; null where it doesn't apply. */
  avalanche: AvalancheLimits | null;
  /** When earlier rain makes the conditions fair or poor; null where wet ground doesn't matter. */
  wetGround: WetGroundLimits | null;
  /**
   * When a night too warm for snow and ice to refreeze makes the conditions fair or poor (soft
   * snow bridges, rockfall); null where it doesn't matter.
   */
  refreeze: TemperatureLimits | null;
  /**
   * When warmth in the 72 hours before makes the conditions fair or poor: an icefall needs a cold
   * spell to form and hold; null where it doesn't matter.
   */
  coldSpell: TemperatureLimits | null;
}

const DAY_TRAVEL = { arriveBy: 12 * 60, leaveFrom: 14 * 60, leaveByAfterSunset: 30 };
const DAY_WINDOW = { from: 8, split: 12, to: 16 };
// Levels 1-2 good, 3 fair, 4-5 poor (docs/ROADMAP.md).
const AVALANCHE = { fairFrom: 3, poorFrom: 4 };
// Any precipitation in an hour (0.1 mm or more) is poor.
const ANY_PRECIPITATION_POOR = { fair: 0, poor: 0 };
// The warmest hour: tiring from 28 °C, a risk of heat exhaustion from 32 °C.
const SUMMER_HEAT = { fair: 28, poor: 32 };
// Ice melts from 0 °C; from +3 °C in the air there is no doubt (the snow's surface, cooling at
// night, can be a little colder than the air above it).
const ABOVE_FREEZING = { fairFromC: 0, poorFromC: 3 };

const WINTER_DAY_TOUR = {
  travel: DAY_TRAVEL,
  weather: DAY_WINDOW,
  weatherLimits: {
    // Thunderstorms are rare in winter, and its precipitation is mostly snow.
    thunderstorm: false,
    rainMmH: { fair: 0, poor: 1 },
    gustKmh: { fair: 40, poor: 60 },
    windChillC: { fair: -15, poor: -25 },
    fog: true,
    heatC: null,
  },
  avalanche: AVALANCHE,
  wetGround: null,
  refreeze: null,
  coldSpell: null,
} satisfies Omit<ActivityProfile, "snow">;

/**
 * The profile of every activity. The limits of the summer and climbing tours are a first
 * set, to be tuned (docs/ROADMAP.md, "Ratings for summer tours").
 */
export const ACTIVITY_PROFILES = {
  skitouring: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 40, fairFromCm: 15 } },
  snowshoeing: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 25, fairFromCm: 10 } },
  hiking: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      thunderstorm: true,
      rainMmH: { fair: 0, poor: 2 },
      gustKmh: { fair: 40, poor: 60 },
      windChillC: { fair: -5, poor: -15 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 20 },
    avalanche: null,
    // Wet grass, roots and slabs are slippery.
    wetGround: { fairFromMm: 10, poorFromMm: 25 },
    refreeze: null,
    coldSpell: null,
  },
  via_ferrata: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // Wet rock and cables are slippery, and exposed sections catch the wind.
    weatherLimits: {
      thunderstorm: true,
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: { fair: 30, poor: 50 },
      windChillC: { fair: -5, poor: -15 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 10 },
    avalanche: null,
    // Wet rock and cables stay slippery after rain.
    wetGround: { fairFromMm: 2, poorFromMm: 10 },
    refreeze: null,
    coldSpell: null,
  },
  mountaineering: {
    travel: DAY_TRAVEL,
    // Alpine tours start at night, and should be down before the afternoon's thunderstorms.
    weather: { from: 4, split: 12, to: 16 },
    weatherLimits: {
      thunderstorm: true,
      // Rain or snow wets rock and hides crevasses.
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: { fair: 30, poor: 50 },
      windChillC: { fair: -15, poor: -25 },
      fog: true,
      // Heat in the valley says little up high; the missing overnight refreeze matters there.
      heatC: null,
    },
    // Glaciers and snow fields always have snow; its depth says nothing here.
    snow: null,
    avalanche: AVALANCHE,
    // Wet rock on ridges, and ice where it freezes overnight.
    wetGround: { fairFromMm: 5, poorFromMm: 15 },
    // Snow bridges hold and loose rock stays frozen only after a night below freezing.
    refreeze: ABOVE_FREEZING,
    coldSpell: null,
  },
  rock_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      thunderstorm: true,
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: { fair: 30, poor: 50 },
      // Cold fingers on cold rock; the wind chill in the shade, a few degrees below the air's.
      windChillC: { fair: 3, poor: -3 },
      fog: false,
      heatC: SUMMER_HEAT,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 5 },
    avalanche: null,
    // Climbing needs dry rock; cracks and slabs stay wet for a day or more after real rain.
    wetGround: { fairFromMm: 1, poorFromMm: 5 },
    refreeze: null,
    coldSpell: null,
  },
  ice_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      // A winter activity: thunderstorms are rare, and the cold is what counts.
      thunderstorm: false,
      // Rain rots the ice, and snow brings spindrift down the gully.
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: { fair: 30, poor: 50 },
      windChillC: { fair: -20, poor: -28 },
      fog: false,
      heatC: null,
    },
    // Icefalls need cold, not snow; many lie in avalanche gullies.
    snow: null,
    avalanche: AVALANCHE,
    wetGround: null,
    refreeze: null,
    // Ice forms and holds only after days below freezing; warmth rots it and brings it down.
    coldSpell: ABOVE_FREEZING,
  },
  mountain_biking: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // Rain makes roots and rock slippery, and speed makes wind chill bite sooner than on foot.
    weatherLimits: {
      thunderstorm: true,
      rainMmH: { fair: 0, poor: 2 },
      gustKmh: { fair: 40, poor: 60 },
      windChillC: { fair: 0, poor: -10 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 10 },
    avalanche: null,
    // Mud and slick roots, and riding soaked trails damages them.
    wetGround: { fairFromMm: 5, poorFromMm: 15 },
    refreeze: null,
    coldSpell: null,
  },
} satisfies Record<TourActivity, ActivityProfile>;
