/**
 * The weather as pictures over the map: per half of the day the precipitation of the wettest hour and the average cloud
 * cover, each in a few classes with a color. The weather run draws them (`src/server/weather/run.ts`), the browser lays
 * them over the map (`src/app/components/map/WeatherLayers.tsx`).
 */

/** From the bottom up. */
export const WEATHER_LAYERS = ["clouds", "precipitation"] as const;
export type WeatherLayer = (typeof WEATHER_LAYERS)[number];

export const DAY_HALVES = ["morning", "afternoon"] as const;
export type DayHalf = (typeof DAY_HALVES)[number];

/** Swiss time; the same for every tour type, also those whose own window starts earlier. */
export const HALF_HOURS: Record<DayHalf, { from: number; to: number }> = {
  morning: { from: 8, to: 12 },
  afternoon: { from: 12, to: 16 },
};

/** What a picture covers: swisstopo's map, about 1 km a pixel, like the finer model. Hours from `from` to before `to`. */
export const MAP_GRID = {
  west: 5.2,
  south: 45.4,
  east: 11.4,
  north: 48.2,
  width: 470,
  height: 312,
  from: HALF_HOURS.morning.from,
  to: HALF_HOURS.afternoon.to,
};

/**
 * From which value on each class starts; below the first the map stays clear. Precipitation in mm in the wettest hour,
 * by the steps of the calculations page; clouds in percent, by those of the weather icons (`weatherCode`).
 */
export const MAP_STEPS = {
  precipitation: [0.1, 0.5, 1, 2, 5],
  clouds: [20, 50, 80],
} as const satisfies Record<WeatherLayer, readonly number[]>;

/** A class's color each. */
export const MAP_COLORS = {
  precipitation: ["#8fd3f4", "#3f9be0", "#2458c5", "#6a2fb0", "#c2188b"],
  clouds: ["#c3c7cf", "#9197a3", "#5d6370"],
} as const satisfies Record<WeatherLayer, readonly string[]>;

/** Which picture: of a day (YYYY-MM-DD), a half of it and a layer. */
export interface MapPlace {
  day: string;
  half: DayHalf;
  layer: WeatherLayer;
}

/** A picture before it is drawn: per pixel 0 (clear) or the number of its class, rows from the north. */
export interface ClassMap extends MapPlace {
  classes: Uint8Array;
}

/** The forecast the maps show: its version, its day and when it was made (ISO). */
export interface ShownForecast {
  version: number;
  day: string;
  asOf: string;
}

/** An hour's values per pixel, NaN where missing; `time` is "YYYY-MM-DDTHH:00" Swiss time. */
export interface MapHour {
  time: string;
  /** In the hour before, mm. */
  precipitation: Float32Array;
  /** Percent. */
  clouds: Float32Array;
}

/**
 * The class of a value. In 0.1 steps, as the page shows precipitation: otherwise the map would be dry where the table
 * has 0.1 mm.
 */
function classOf(value: number, steps: readonly number[]): number {
  const rounded = Math.round(value * 10) / 10;
  return steps.filter((step) => rounded >= step).length;
}

/** How a half's hours become one value: the wettest hour, the average cloud cover. */
const COMBINE: Record<WeatherLayer, (hours: readonly Float32Array[], pixel: number) => number> = {
  precipitation: (hours, pixel) => Math.max(...hours.map((hour) => hour[pixel] ?? NaN)),
  clouds: (hours, pixel) => hours.reduce((sum, hour) => sum + (hour[pixel] ?? NaN), 0) / hours.length,
};

/**
 * The pictures of the days in `hours`. A half with a missing hour or value has none: a gap would look like dry, clear
 * weather.
 */
export function classMaps(hours: readonly MapHour[]): ClassMap[] {
  const byTime = new Map(hours.map((hour) => [hour.time, hour]));
  const days = [...new Set(hours.map(({ time }) => time.slice(0, 10)))];
  return days.flatMap((day) =>
    DAY_HALVES.flatMap((half) => {
      const { from, to } = HALF_HOURS[half];
      const own = Array.from({ length: to - from }, (_, i) =>
        byTime.get(`${day}T${String(from + i).padStart(2, "0")}:00`),
      ).filter((hour) => hour !== undefined);
      if (own.length < to - from) {
        return [];
      }
      return WEATHER_LAYERS.flatMap((layer) => {
        const series = own.map((hour) => hour[layer]);
        const values = Float64Array.from(own[0]?.[layer] ?? [], (_, pixel) => COMBINE[layer](series, pixel));
        return values.some(Number.isNaN)
          ? []
          : [{ day, half, layer, classes: Uint8Array.from(values, (value) => classOf(value, MAP_STEPS[layer])) }];
      });
    }),
  );
}

/** Where the browser gets a picture. The version is in the address, so it never changes and caches can keep it. */
export const weatherMapPath = (version: number, { day, half, layer }: MapPlace) =>
  `/api/weather-maps/${version}/${day}/${half}/${layer}`;
