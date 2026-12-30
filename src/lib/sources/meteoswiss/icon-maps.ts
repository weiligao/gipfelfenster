/**
 * The pictures the extractor (pipelines/weather/extract/extract.py) reads from MeteoSwiss's ICON-CH1/CH2 forecast for
 * the weather maps: a line of JSON with the hours and the pictures, then float32 values per picture.
 */
import { z } from "zod";
import { classMaps, MAP_GRID, type ClassMap, type WeatherLayer } from "../../weather/maps";
import { isFog, SNOW_CM_PER_MM, swissTime } from "./icon";

/** The model's variables the maps need, and the hours of the day (Swiss time) from the first to before the last. */
const VARIABLE_HOURS = {
  TOT_PREC: [8, 16],
  CLCT: [8, 16],
  LPI: [8, 16],
  VMAX_10M: [8, 16],
  VIS: [8, 16],
  // Snowfall counts over the 24 hours before the morning.
  SNOW_GSP: [0, 24],
  H_SNOW: [8, 9],
} as const;
type Variable = keyof typeof VARIABLE_HOURS;

/** What the extractor is asked for. */
export const ICON_MAP = { ...MAP_GRID, hours: VARIABLE_HOURS };

const headerSchema = z.object({
  hours: z.array(z.string()),
  /** The variable and the index of its hour. */
  pictures: z.array(z.tuple([z.string(), z.number()])),
});
const PIXELS = MAP_GRID.width * MAP_GRID.height;
const BYTES = PIXELS * Float32Array.BYTES_PER_ELEMENT;

export function iconMaps(file: Uint8Array): ClassMap[] {
  const start = file.indexOf(0x0a) + 1;
  const { hours, pictures } = headerSchema.parse(JSON.parse(new TextDecoder().decode(file.subarray(0, start))));
  if (file.length !== start + pictures.length * BYTES) {
    throw new Error(`The extractor's maps have ${file.length - start} bytes for ${pictures.length} pictures`);
  }
  const places = new Map(pictures.map(([variable, hour], i) => [`${variable}|${hour}`, start + i * BYTES]));
  const read = (variable: Variable, hour: number): Float32Array | null => {
    const at = places.get(`${variable}|${hour}`);
    // A copy, as a Float32Array has to start at a multiple of 4 bytes. Not by `slice`: a Buffer's shares its memory.
    return at === undefined ? null : new Float32Array(new Uint8Array(file.subarray(at, at + BYTES)).buffer);
  };
  const scaled = (factor: number, variable: Variable, hour: number) =>
    read(variable, hour)?.map((value) => value * factor) ?? null;
  const layers: Record<WeatherLayer, (hour: number) => Float32Array | null> = {
    precipitation: (hour) => read("TOT_PREC", hour),
    clouds: (hour) => read("CLCT", hour),
    thunderstorm: (hour) => read("LPI", hour),
    gusts: (hour) => scaled(3.6, "VMAX_10M", hour),
    fog: (hour) => {
      const precipitation = read("TOT_PREC", hour);
      return (
        read("VIS", hour)?.map((visibilityM, pixel) => {
          const precipitationMm = precipitation?.[pixel] ?? NaN;
          return Number.isNaN(visibilityM + precipitationMm) ? NaN : Number(isFog({ visibilityM, precipitationMm }));
        }) ?? null
      );
    },
    freshSnow: (hour) => scaled(SNOW_CM_PER_MM, "SNOW_GSP", hour),
    snowDepth: (hour) => scaled(100, "H_SNOW", hour),
  };
  return classMaps({ times: hours.map(swissTime), picture: (layer, hour) => layers[layer](hour) });
}
