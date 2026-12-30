import { isOnSnow, type ActivityProfile } from "../activities";
import { lpiStep, THUNDERSTORM_LPI } from "./day";

/**
 * The weather as pictures over the map: of a half of the day or of the whole day, in a few classes with a color each.
 * The weather run draws them (`src/server/weather/run.ts`), the browser lays one over the map
 * (`src/app/components/map/useWeatherOnMap.ts`).
 */

/** In the order of the choice on the map. */
export const WEATHER_LAYERS = [
  "precipitation",
  "clouds",
  "thunderstorm",
  "gusts",
  "fog",
  "freshSnow",
  "snowDepth",
] as const;
export type WeatherLayer = (typeof WEATHER_LAYERS)[number];

export const DAY_HALVES = ["morning", "afternoon"] as const;
export type DayHalf = (typeof DAY_HALVES)[number];
/** What a picture is for: a half of the day, or all of it. */
export const DAY_PARTS = [...DAY_HALVES, "day"] as const;
export type DayPart = (typeof DAY_PARTS)[number];

/** Swiss time; the same for every tour type, also those whose own window starts earlier. */
export const HALF_HOURS: Record<DayHalf, { from: number; to: number }> = {
  morning: { from: 8, to: 12 },
  afternoon: { from: 12, to: 16 },
};

/** The snow is that of the morning, when the tours start: the depth at this hour, the fresh snow of the 24 before. */
const SNOW_HOUR = HALF_HOURS.morning.from;

/** What a picture covers: swisstopo's map, about 1 km a pixel, like the finer model. */
export const MAP_GRID = {
  west: 5.2,
  south: 45.4,
  east: 11.4,
  north: 48.2,
  width: 470,
  height: 312,
};

const round1 = (value: number) => Math.round(value * 10) / 10;
const highest = (hours: readonly Float32Array[], pixel: number) =>
  hours.reduce((max, hour) => Math.max(max, hour[pixel] ?? NaN), -Infinity);
const sum = (hours: readonly Float32Array[], pixel: number) =>
  hours.reduce((total, hour) => total + (hour[pixel] ?? NaN), 0);

interface LayerSpec {
  per: "half" | "day";
  /** From which value on each class starts; below the first the map stays clear. */
  steps: readonly number[];
  /** A class's color each. */
  colors: readonly string[];
  /** How the hours become one value. */
  combine: (hours: readonly Float32Array[], pixel: number) => number;
  /** As the table rounds it: otherwise the map would be dry where the table has 0.1 mm. */
  round: (value: number) => number;
}

/** The steps are those of the calculations page and the ratings, where they have some. */
export const MAP_LAYERS: Record<WeatherLayer, LayerSpec> = {
  /** mm in the wettest hour. */
  precipitation: {
    per: "half",
    steps: [0.1, 0.5, 1, 2, 5],
    colors: ["#8fd3f4", "#3f9be0", "#2458c5", "#6a2fb0", "#c2188b"],
    combine: highest,
    round: round1,
  },
  /** Average cover in percent, by the steps of the weather icons (`weatherCode`). */
  clouds: {
    per: "half",
    steps: [20, 50, 80],
    colors: ["#c3c7cf", "#9197a3", "#5d6370"],
    combine: (hours, pixel) => sum(hours, pixel) / hours.length,
    round: round1,
  },
  /** Lightning potential, J/kg: possible, likely. */
  thunderstorm: {
    per: "half",
    steps: [0.1, THUNDERSTORM_LPI],
    colors: ["#f5a800", "#c4161c"],
    combine: highest,
    round: lpiStep,
  },
  /** km/h, the strongest. */
  gusts: {
    per: "half",
    steps: [20, 30, 40, 50, 60],
    colors: ["#9fdcb4", "#f2d43d", "#f0902a", "#d1382c", "#7d1f7a"],
    combine: highest,
    round: Math.round,
  },
  /** 1 in an hour with fog. */
  fog: { per: "half", steps: [1], colors: ["#7a6a9c"], combine: highest, round: (value) => value },
  /** cm in the 24 hours before the morning. */
  freshSnow: {
    per: "day",
    steps: [1, 10, 20, 30, 50],
    colors: ["#a6d8f0", "#5aa5dc", "#3566c4", "#6a2fb0", "#c2188b"],
    combine: sum,
    round: Math.round,
  },
  /** cm in the morning. */
  snowDepth: {
    per: "day",
    steps: [1, 10, 25, 50, 100, 200],
    colors: ["#d9b98a", "#a9d6c8", "#6fbcd8", "#3f8fd0", "#2f5fb5", "#4a2f8f"],
    combine: sum,
    round: Math.round,
  },
};

export const partsOf = (layer: WeatherLayer): readonly DayPart[] =>
  MAP_LAYERS[layer].per === "half" ? DAY_HALVES : ["day"];

/** The layers for a tour type: what its ratings use, and the fresh snow where the tour is done on snow. */
export function weatherLayersFor(profile: ActivityProfile): WeatherLayer[] {
  const hidden: Partial<Record<WeatherLayer, boolean>> = {
    thunderstorm: profile.weatherLimits.thunderstorm === null,
    fog: !profile.weatherLimits.fog,
    freshSnow: !isOnSnow(profile),
  };
  return WEATHER_LAYERS.filter((layer) => !hidden[layer]);
}

/** Which picture: of a day (YYYY-MM-DD), a part of it and a layer. */
export interface MapPlace {
  day: string;
  part: DayPart;
  layer: WeatherLayer;
}

/** A picture before it is drawn: per pixel 0 (clear) or the number of its class, rows from the north. */
export interface ClassMap extends MapPlace {
  classes: Uint8Array;
}

/** The forecast, or the avalanche bulletin, that the maps show: its version, its day and when it was made (ISO). */
export interface ShownForecast {
  version: number;
  day: string;
  asOf: string;
}

/** The forecast's hours per pixel. */
export interface MapHours {
  /** Consecutive, "YYYY-MM-DDTHH:00" Swiss time. */
  times: readonly string[];
  /**
   * A layer's values in the hour with this index, NaN where missing; null without a picture. Precipitation (mm), gusts
   * (km/h) and fresh snow (cm) are those of the hour before.
   */
  picture: (layer: WeatherLayer, hour: number) => Float32Array | null;
}

/** The first hour of a part of the day and the one after its last, as indexes; null if the forecast lacks one. */
function hoursOf(times: readonly string[], { day, part, layer }: MapPlace): { from: number; to: number } | null {
  const at = (hour: number) => times.indexOf(`${day}T${String(hour).padStart(2, "0")}:00`);
  if (part !== "day") {
    const [from, last] = [at(HALF_HOURS[part].from), at(HALF_HOURS[part].to - 1)];
    return from === -1 || last === -1 ? null : { from, to: last + 1 };
  }
  const morning = at(SNOW_HOUR);
  const from = layer === "freshSnow" ? morning - 24 : morning;
  return morning === -1 || from < 0 ? null : { from, to: layer === "freshSnow" ? morning : morning + 1 };
}

/**
 * The pictures of the days in `hours`. A part with a missing hour or value has none: a gap would look like dry, clear
 * weather.
 */
export function classMaps({ times, picture }: MapHours): ClassMap[] {
  const days = [...new Set(times.map((time) => time.slice(0, 10)))];
  return days.flatMap((day) =>
    WEATHER_LAYERS.flatMap((layer) =>
      partsOf(layer).flatMap((part) => {
        const place = { day, part, layer };
        const hours = hoursOf(times, place);
        if (!hours) {
          return [];
        }
        const series = Array.from({ length: hours.to - hours.from }, (_, i) => picture(layer, hours.from + i));
        const known = series.filter((hour) => hour !== null);
        if (known.length < series.length) {
          return [];
        }
        const { steps, combine, round } = MAP_LAYERS[layer];
        const values = Float64Array.from(known[0] ?? [], (_, pixel) => round(combine(known, pixel)));
        return values.some(Number.isNaN)
          ? []
          : [{ ...place, classes: Uint8Array.from(values, (value) => steps.filter((step) => value >= step).length) }];
      }),
    ),
  );
}

/** Where the browser gets a picture. The version is in the address, so it never changes and caches can keep it. */
export const weatherMapPath = (version: number, { day, part, layer }: MapPlace) =>
  `/api/weather-maps/${version}/${day}/${part}/${layer}`;
