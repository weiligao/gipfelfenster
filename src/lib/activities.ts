import type { TrailNetwork } from "./notices/closures";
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
   * How a possible thunderstorm (any lightning potential) rates the weather; a likely one is
   * always poor. Null where thunderstorms don't count: on winter tours.
   */
  thunderstorm: "fair" | "poor" | null;
  /** Precipitation (rain or snow) in the wettest hour of a half of the window, mm. */
  rainMmH: Limit | null;
  /**
   * The strongest gust above, km/h. Walking guides: from 30 km/h you feel it on ridges, from 40
   * balance suffers, from 50 walking is hard; on cables, rock and ice, sooner.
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
 * point, poor from `poorFromCm`. On prepared trails (winter hiking, cross-country) any depth will do: it is only shown.
 */
export type SnowLimits =
  | { kind: "need"; goodFromCm: number; fairFromCm: number }
  | { kind: "hazard"; fairFromCm: number; poorFromCm: number }
  | { kind: "shown" };

/**
 * Rock, trails and roots still wet from the rain before the window: the rain of the 24 hours
 * before, plus half the rain of the 24 hours before those, fair from `fairFromMm` at any point,
 * poor from `poorFromMm`. How fast the ground dries (sun, wind, aspect) isn't known, so these
 * are cautious.
 */
interface WetGroundLimits {
  fairFromMm: number;
  poorFromMm: number;
}

/**
 * An icefall needs a cold spell: the ice days in a row before the tour at its waterfall or crag (24
 * hours that stayed below 0 °C, see `IceDays` in src/lib/weather/day.ts), good from
 * `goodFromDays`, fair from `fairFromDays`, poor below.
 */
interface ColdSpellLimits {
  goodFromDays: number;
  fairFromDays: number;
}

/** From which danger level the conditions are fair or poor; equal where no level is fair. */
interface AvalancheLimits {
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
  /** How much snow the tour needs or tolerates (src/lib/conditions/rating.ts); null: neither rated nor shown. */
  snow: SnowLimits | null;
  /** When the avalanche danger makes the conditions fair or poor; null where it doesn't apply. */
  avalanche: AvalancheLimits | null;
  /** When earlier rain makes the conditions fair or poor; null where wet ground doesn't matter. */
  wetGround: WetGroundLimits | null;
  /** How long a cold spell an icefall needs; null where it doesn't matter. */
  coldSpell: ColdSpellLimits | null;
  /** The signposted trails whose closures matter for the tour (src/lib/notices/closures.ts); they never change a rating. */
  closuresOn: readonly TrailNetwork[];
  /** Whether you travel with a bike: only the connections that take one count (src/lib/travel/bike.ts). */
  withBike?: true;
}

/** The limits the conditions are rated by. */
export type ConditionsLimits = Pick<ActivityProfile, "snow" | "avalanche" | "wetGround" | "coldSpell">;

const DAY_TRAVEL = { arriveBy: 12 * 60, leaveFrom: 14 * 60, leaveByAfterSunset: 30 };
const DAY_WINDOW = { from: 8, split: 12, to: 16 };
// Levels 1-2 good, 3-5 poor: at 3 (considerable) most fatal accidents happen, and staying safe
// depends on the slopes, which the app doesn't see.
const AVALANCHE = { fairFrom: 3, poorFrom: 3 };
// Any precipitation in an hour (0.1 mm or more) is poor.
const ANY_PRECIPITATION_POOR = { fair: 0, poor: 0 };
// The warmest hour: tiring from 26 °C; from 30 °C (MeteoSwiss's hot day) a risk of heat
// exhaustion on a long climb.
const SUMMER_HEAT = { fair: 26, poor: 30 };
// Gusts on foot and on skis, and where hands and balance are needed (cables, rock, ridges, ice).
const WALKING_GUSTS = { fair: 30, poor: 50 };
const EXPOSED_GUSTS = { fair: 25, poor: 40 };

const WINTER_DAY_TOUR = {
  travel: DAY_TRAVEL,
  weather: DAY_WINDOW,
  weatherLimits: {
    // Thunderstorms are rare in winter, and its precipitation is mostly snow.
    thunderstorm: null,
    // Steady snowfall cuts the view and hides the track.
    rainMmH: { fair: 0, poor: 0.5 },
    gustKmh: WALKING_GUSTS,
    // Breaks get unpleasant from −10; from −20 frostbite comes close.
    windChillC: { fair: -10, poor: -20 },
    fog: true,
    heatC: null,
  },
  avalanche: AVALANCHE,
  wetGround: null,
  coldSpell: null,
  // The way leads over snow, not along the trail.
  closuresOn: [],
} satisfies Omit<ActivityProfile, "snow">;

/** The profile of every activity. */
export const ACTIVITY_PROFILES = {
  // Below 50 cm stones show on wind-blown spots; below 25 the descent is a scramble.
  skitouring: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 50, fairFromCm: 25 } },
  snowshoeing: { ...WINTER_DAY_TOUR, snow: { kind: "need", goodFromCm: 30, fairFromCm: 15 } },
  // The trails are prepared, so a depth says little; how well they are kept isn't known.
  // Prepared trails, many of them on the paths of the summer network.
  winter_hiking: { ...WINTER_DAY_TOUR, snow: { kind: "shown" }, closuresOn: ["hiking"] },
  // Groomed, some with machine-made snow. SchweizMobil's manual: they run on ground safe from avalanches and are closed
  // in case of danger, so nothing is rated.
  cross_country_skiing: { ...WINTER_DAY_TOUR, snow: { kind: "shown" }, avalanche: null },
  hiking: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      // You can turn back before a thunderstorm.
      thunderstorm: "fair",
      // From 1 mm/h you're soaked within the hour.
      rainMmH: { fair: 0, poor: 1 },
      gustKmh: WALKING_GUSTS,
      windChillC: { fair: -5, poor: -15 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    // From 10 cm the trail is hidden and steep grass gets treacherous.
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 10 },
    avalanche: null,
    // Wet grass, roots and slabs are slippery.
    wetGround: { fairFromMm: 5, poorFromMm: 15 },
    coldSpell: null,
    closuresOn: ["hiking"],
  },
  via_ferrata: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // Wet rock and cables are slippery, exposed sections catch the wind, and you can't get
    // off a cable quickly before a thunderstorm.
    weatherLimits: {
      thunderstorm: "poor",
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: EXPOSED_GUSTS,
      windChillC: { fair: -5, poor: -15 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    // Snow buries and ices cables and rungs.
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 5 },
    avalanche: null,
    // Wet rock and cables stay slippery after rain.
    wetGround: { fairFromMm: 1, poorFromMm: 5 },
    coldSpell: null,
    closuresOn: ["hiking"],
  },
  mountaineering: {
    travel: DAY_TRAVEL,
    // Alpine tours start at night, and should be down before the afternoon's thunderstorms.
    weather: { from: 4, split: 12, to: 16 },
    weatherLimits: {
      // A ridge is no place to wait out a thunderstorm.
      thunderstorm: "poor",
      // Rain or snow wets rock and hides crevasses.
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: EXPOSED_GUSTS,
      windChillC: { fair: -10, poor: -20 },
      fog: true,
      // Heat in the valley says little up high.
      heatC: null,
    },
    // Glaciers and snow fields always have snow; its depth says nothing here.
    snow: null,
    avalanche: AVALANCHE,
    // Wet rock on ridges, and ice where it freezes overnight.
    wetGround: { fairFromMm: 2, poorFromMm: 10 },
    coldSpell: null,
    closuresOn: ["hiking"],
  },
  rock_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      thunderstorm: "poor",
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: EXPOSED_GUSTS,
      // Fingers go numb on cold rock; the wind chill in the shade, a few degrees below the air's.
      windChillC: { fair: 5, poor: 0 },
      fog: false,
      heatC: SUMMER_HEAT,
    },
    // Any snow on the rock is poor.
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 1 },
    avalanche: null,
    // Climbing needs dry rock; cracks and slabs stay wet for a day or more after real rain.
    wetGround: { fairFromMm: 1, poorFromMm: 3 },
    coldSpell: null,
    closuresOn: ["hiking"],
  },
  ice_climbing: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    weatherLimits: {
      // A winter activity: thunderstorms are rare, and the cold is what counts.
      thunderstorm: null,
      // Rain rots the ice, and snow brings spindrift down the gully.
      rainMmH: ANY_PRECIPITATION_POOR,
      gustKmh: EXPOSED_GUSTS,
      // Belaying means standing still for long.
      windChillC: { fair: -15, poor: -25 },
      fog: false,
      heatC: null,
    },
    // Icefalls need cold, not snow; many lie in avalanche gullies.
    snow: null,
    avalanche: AVALANCHE,
    wetGround: null,
    // Ice forms in about a week of frost and holds while it lasts; a thaw rots it and brings
    // it down. A full week in a row good, four to six fair (thin or recovering ice), less poor.
    coldSpell: { goodFromDays: 7, fairFromDays: 4 },
    closuresOn: ["hiking"],
  },
  cycling: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // As on a mountain bike: speed makes rain and wind chill bite sooner than on foot, and gusts push you off your line.
    weatherLimits: {
      thunderstorm: "fair",
      rainMmH: { fair: 0, poor: 1 },
      gustKmh: WALKING_GUSTS,
      windChillC: { fair: 0, poor: -10 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    // The forecast's snow lies on the ground around: whether the road is cleared isn't known.
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 5 },
    avalanche: null,
    // Nine tenths of the routes are paved, and asphalt dries fast.
    wetGround: null,
    coldSpell: null,
    closuresOn: ["cycling"],
    withBike: true,
  },
  mountain_biking: {
    travel: DAY_TRAVEL,
    weather: DAY_WINDOW,
    // Rain makes roots and rock slippery, and speed makes wind chill bite sooner than on foot.
    weatherLimits: {
      thunderstorm: "fair",
      rainMmH: { fair: 0, poor: 1 },
      gustKmh: WALKING_GUSTS,
      windChillC: { fair: 0, poor: -10 },
      fog: true,
      heatC: SUMMER_HEAT,
    },
    snow: { kind: "hazard", fairFromCm: 1, poorFromCm: 5 },
    avalanche: null,
    // Mud and slick roots, and riding soaked trails damages them.
    wetGround: { fairFromMm: 3, poorFromMm: 10 },
    coldSpell: null,
    // Bikes share many hiking trails, and some pass roads.
    closuresOn: ["hiking", "mountain-bike", "cycling"],
    withBike: true,
  },
} satisfies Record<TourActivity, ActivityProfile>;

export const travelsWithBike = (activity: TourActivity): boolean => "withBike" in ACTIVITY_PROFILES[activity];

/** Whether the tour is done on snow: then the fresh snow and the stations nearby are shown too, and the winter map. */
export const isOnSnow = ({ snow }: Pick<ActivityProfile, "snow">): boolean => snow !== null && snow.kind !== "hazard";

/**
 * Whether the ground is never rated, only at most the avalanche danger. Then a tour without a rating of its conditions
 * has nothing to rate, which isn't a value missing: the bulletin reaches only to tomorrow.
 */
export const mayRateNothing = ({ snow, wetGround, coldSpell }: ConditionsLimits): boolean =>
  (snow === null || snow.kind === "shown") && wetGround === null && coldSpell === null;

/** Whether the avalanche danger is all that the conditions rate. */
export const ratesOnlyAvalanche = (limits: ConditionsLimits): boolean =>
  limits.avalanche !== null && mayRateNothing(limits);

/** Whether the conditions are never rated. */
export const ratesNothing = (limits: ConditionsLimits): boolean => limits.avalanche === null && mayRateNothing(limits);

/** Whether closures are looked for on an activity's tours. */
export const showsClosures = (activity: TourActivity) => ACTIVITY_PROFILES[activity].closuresOn.length > 0;
