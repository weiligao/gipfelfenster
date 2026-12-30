import { describe, expect, it } from "vitest";
import { MAP_GRID, type ClassMap, type WeatherLayer } from "../../weather/maps";
import { ICON_MAP, iconMaps } from "./icon-maps";

const PIXELS = MAP_GRID.width * MAP_GRID.height;
/** From midnight on the 14th, Swiss time, 48 hours. */
const HOURS = Array.from({ length: 48 }, (_, i) =>
  new Date(Date.UTC(2026, 11, 13, 23 + i)).toISOString().replace(":00.000Z", "Z"),
);

/** The extractor's file, with the first pixel's value of a variable in the hour with this index; the others are 0. */
function file(first: (variable: string, hour: number) => number): Uint8Array {
  const pictures = Object.entries(ICON_MAP.hours).flatMap(([variable, [from, to]]) =>
    HOURS.flatMap((_, i) => (i % 24 >= from && i % 24 < to ? [[variable, i] as const] : [])),
  );
  return Buffer.concat([
    Buffer.from(`${JSON.stringify({ hours: HOURS, pictures })}\n`),
    ...pictures.map(([variable, hour]) => {
      const values = new Float32Array(PIXELS);
      values[0] = first(variable, hour);
      return Buffer.from(values.buffer);
    }),
  ]);
}

/** The first pixel's class per part of the 15th. */
const firstOf = (maps: ClassMap[], layer: WeatherLayer) =>
  Object.fromEntries(
    maps
      .filter((map) => map.layer === layer && map.day === "2026-12-15")
      .map(({ part, classes }) => [part, classes[0]]),
  );

describe("iconMaps", () => {
  it("reads the hours in Swiss time and the values in the map's units", () => {
    // Hour 36 is noon on the 15th, the afternoon's first.
    const values: Record<string, Record<number, number>> = {
      TOT_PREC: { 36: 3 },
      LPI: { 33: 2 },
      VMAX_10M: { 33: 10 },
      SNOW_GSP: { 20: 20 },
      H_SNOW: { 32: 0.6 },
    };
    // All in one file: making the maps takes seconds in CI.
    const maps = iconMaps(file((variable, hour) => (variable === "CLCT" ? 90 : (values[variable]?.[hour] ?? 0))));
    expect(firstOf(maps, "precipitation")).toEqual({ morning: 0, afternoon: 4 });
    expect(firstOf(maps, "clouds")).toEqual({ morning: 3, afternoon: 3 });
    expect(firstOf(maps, "thunderstorm")).toEqual({ morning: 2, afternoon: 0 });
    // 10 m/s are 36 km/h.
    expect(firstOf(maps, "gusts")).toEqual({ morning: 2, afternoon: 0 });
    // 20 mm of water are 14 cm of snow.
    expect(firstOf(maps, "freshSnow")).toEqual({ day: 2 });
    expect(firstOf(maps, "snowDepth")).toEqual({ day: 4 });
  }, 20_000);

  it("shows fog where it is hard to see and dry", () => {
    const clear = { VIS: 20_000 };
    const fog = (variable: string, hour: number) => {
      if (variable === "VIS") {
        return hour === 33 || hour === 37 ? 500 : clear.VIS;
      }
      return variable === "TOT_PREC" && hour === 37 ? 0.2 : 0;
    };
    expect(firstOf(iconMaps(file(fog)), "fog")).toEqual({ morning: 1, afternoon: 0 });
  }, 20_000);

  it("refuses a file that was cut short", () => {
    expect(() => iconMaps(file(() => 0).subarray(0, -4))).toThrow("The extractor's maps have");
  });
});
