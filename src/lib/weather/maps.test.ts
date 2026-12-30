import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import { classMaps, HALF_HOURS, MAP_COLORS, MAP_STEPS, WEATHER_LAYERS, weatherMapPath, type MapHour } from "./maps";

/** The hours from 8 to before 16 on a day, three pixels each. */
const hours = (of: (hour: number) => Partial<Record<"precipitation" | "clouds", number[]>> = () => ({})): MapHour[] =>
  Array.from({ length: 8 }, (_, i) => {
    const { precipitation = [0, 0, 0], clouds = [0, 0, 0] } = of(i + 8);
    return {
      time: `2026-12-15T${String(i + 8).padStart(2, "0")}:00`,
      precipitation: Float32Array.from(precipitation),
      clouds: Float32Array.from(clouds),
    };
  });
const find = (given: MapHour[], half: string, layer: string) =>
  classMaps(given).find((map) => map.half === half && map.layer === layer);

describe("classMaps", () => {
  it("has a picture per half and layer, clear without clouds and precipitation", () => {
    const maps = classMaps(hours());
    expect(maps.map(({ day, half, layer }) => `${day} ${half} ${layer}`)).toEqual([
      "2026-12-15 morning clouds",
      "2026-12-15 morning precipitation",
      "2026-12-15 afternoon clouds",
      "2026-12-15 afternoon precipitation",
    ]);
    expect(maps.every(({ classes }) => [...classes].join() === "0,0,0")).toBe(true);
  });

  it("takes the wettest hour of the half, in the table's steps of 0.1 mm", () => {
    const given = hours((hour) => ({ precipitation: hour === 11 ? [0.04, 0.05, 7] : [0, 0, 1.2] }));
    expect([...(find(given, "morning", "precipitation")?.classes ?? [])]).toEqual([0, 1, 5]);
    expect([...(find(given, "afternoon", "precipitation")?.classes ?? [])]).toEqual([0, 0, 3]);
  });

  it("takes the average cloud cover of the half", () => {
    const given = hours((hour) => ({ clouds: hour < 10 ? [100, 0, 100] : [0, 30, 100] }));
    expect([...(find(given, "morning", "clouds")?.classes ?? [])]).toEqual([2, 0, 3]);
    expect([...(find(given, "afternoon", "clouds")?.classes ?? [])]).toEqual([0, 1, 3]);
  });

  it("has none for a half with a missing hour or value: a gap would look like clear weather", () => {
    const late = hours().slice(1);
    expect(classMaps(late).map(({ half }) => half)).toEqual(["afternoon", "afternoon"]);
    const gap = hours((hour) => (hour === 13 ? { precipitation: [0, NaN, 0] } : {}));
    expect(find(gap, "afternoon", "precipitation")).toBeUndefined();
    expect(find(gap, "afternoon", "clouds")).toBeDefined();
  });
});

describe("the maps' constants", () => {
  it("have a color per class and the hours of a day tour", () => {
    for (const layer of WEATHER_LAYERS) {
      expect(MAP_COLORS[layer]).toHaveLength(MAP_STEPS[layer].length);
    }
    const { from, split, to } = ACTIVITY_PROFILES.hiking.weather;
    expect(HALF_HOURS).toEqual({ morning: { from, to: split }, afternoon: { from: split, to } });
  });
});

describe("weatherMapPath", () => {
  it("names the version, the day, the half and the layer", () => {
    expect(weatherMapPath(12, { day: "2026-12-15", half: "morning", layer: "clouds" })).toBe(
      "/api/weather-maps/12/2026-12-15/morning/clouds",
    );
  });
});
