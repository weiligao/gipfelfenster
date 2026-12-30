/**
 * The pictures the extractor (pipelines/weather/extract/extract.py) reads from MeteoSwiss's ICON-CH1/CH2 forecast for
 * the weather maps: a line of JSON with the hours, then two pictures of float32 per hour.
 */
import { z } from "zod";
import { classMaps, MAP_GRID, type ClassMap } from "../../weather/maps";
import { swissTime } from "./icon";

const headerSchema = z.object({ hours: z.array(z.string()) });
const PIXELS = MAP_GRID.width * MAP_GRID.height;
const BYTES = PIXELS * Float32Array.BYTES_PER_ELEMENT;

export function iconMaps(file: Uint8Array): ClassMap[] {
  const start = file.indexOf(0x0a) + 1;
  const { hours } = headerSchema.parse(JSON.parse(new TextDecoder().decode(file.subarray(0, start))));
  if (file.length !== start + hours.length * 2 * BYTES) {
    throw new Error(`The extractor's maps have ${file.length - start} bytes for ${hours.length} hours`);
  }
  // A copy, as a Float32Array has to start at a multiple of 4 bytes. Not by `slice`: a Buffer's shares its memory.
  const picture = (i: number) =>
    new Float32Array(new Uint8Array(file.subarray(start + i * BYTES, start + (i + 1) * BYTES)).buffer);
  return classMaps(
    hours.map((time, i) => ({ time: swissTime(time), precipitation: picture(2 * i), clouds: picture(2 * i + 1) })),
  );
}
