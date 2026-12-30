import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import { getMessages } from "../i18n";
import { PUBLIC_LOCALES } from "../i18n/locale";
import { classMaps, HALF_HOURS, MAP_LAYERS, partsOf, WEATHER_LAYERS, weatherLayersFor, weatherMapPath } from "./maps";
import type { DayPart, WeatherLayer } from "./maps";

/** From midnight on the 14th to before midnight on the 15th, as a run sees them. */
const TIMES = ["2026-12-14", "2026-12-15"].flatMap((day) =>
  Array.from({ length: 24 }, (_, hour) => `${day}T${String(hour).padStart(2, "0")}:00`),
);

/** The classes of a layer's picture on the 15th, from its values per hour ("15T09" …), one per pixel. */
function classes(
  layer: WeatherLayer,
  part: DayPart,
  values: (hour: string) => number[] | null,
  times: readonly string[] = TIMES,
) {
  const maps = classMaps({
    times,
    picture: (asked, i) => {
      const own = asked === layer ? values((times[i] ?? "").slice(8, 13)) : null;
      return own && Float32Array.from(own);
    },
  });
  const map = maps.find((one) => one.day === "2026-12-15" && one.part === part);
  return map && [...map.classes];
}

describe("classMaps", () => {
  it("takes the wettest hour of the half, in the table's steps of 0.1 mm", () => {
    const values = (hour: string) => (hour === "15T11" ? [0.04, 0.05, 7] : [0, 0, 1.2]);
    expect(classes("precipitation", "morning", values)).toEqual([0, 1, 5]);
    expect(classes("precipitation", "afternoon", values)).toEqual([0, 0, 3]);
  });

  it("takes the average cloud cover of the half", () => {
    const values = (hour: string) => (hour < "15T10" ? [100, 0, 100] : [0, 30, 100]);
    expect(classes("clouds", "morning", values)).toEqual([2, 0, 3]);
    expect(classes("clouds", "afternoon", values)).toEqual([0, 1, 3]);
  });

  it("calls a thunderstorm possible with any lightning potential, and likely only from 1 J/kg", () => {
    expect(classes("thunderstorm", "morning", () => [0, 0.001, 0.99, 1])).toEqual([0, 1, 1, 2]);
  });

  it("takes the strongest gust, and an hour with fog", () => {
    const at = (value: number) => (hour: string) => [hour === "15T13" ? value : 0];
    expect(classes("gusts", "afternoon", at(49.6))).toEqual([4]);
    expect(classes("fog", "afternoon", at(1))).toEqual([1]);
    expect(classes("fog", "morning", at(1))).toEqual([0]);
  });

  it("adds up the fresh snow of the 24 hours before 8:00", () => {
    // The hour at 8:00 on the 14th counts, the one on the 15th doesn't.
    const values = (hour: string) => [hour === "14T08" ? 12 : 0, hour === "15T08" ? 40 : 0, 1];
    expect(classes("freshSnow", "day", values)).toEqual([2, 0, 3]);
  });

  it("takes the snow depth at 8:00", () => {
    expect(classes("snowDepth", "day", (hour) => (hour === "15T08" ? [0.4, 60] : null))).toEqual([0, 4]);
  });

  it("has none for a part with a missing hour or value: a gap would look like clear weather", () => {
    const late = TIMES.slice(TIMES.indexOf("2026-12-15T09:00"));
    expect(classes("gusts", "morning", () => [0], late)).toBeUndefined();
    expect(classes("gusts", "afternoon", () => [0], late)).toEqual([0]);
    expect(classes("snowDepth", "day", () => [0], late)).toBeUndefined();
    const today = TIMES.slice(24);
    expect(classes("freshSnow", "day", () => [0], today)).toBeUndefined();
    expect(classes("precipitation", "afternoon", (hour) => (hour === "15T13" ? [0, NaN] : [0, 0]))).toBeUndefined();
    expect(classes("precipitation", "afternoon", (hour) => (hour === "15T13" ? null : [0]))).toBeUndefined();
  });
});

describe("the layers", () => {
  it("have a color and a name per class, in every language, and the hours of a day tour", () => {
    for (const layer of WEATHER_LAYERS) {
      const { colors, steps } = MAP_LAYERS[layer];
      expect(colors).toHaveLength(steps.length);
      for (const messages of PUBLIC_LOCALES.map(getMessages)) {
        expect(messages.map.layers[layer].legend).toHaveLength(steps.length);
      }
    }
    const { from, split, to } = ACTIVITY_PROFILES.hiking.weather;
    expect(HALF_HOURS).toEqual({ morning: { from, to: split }, afternoon: { from: split, to } });
  });

  it("are those the tour type rates", () => {
    expect(weatherLayersFor(ACTIVITY_PROFILES.hiking)).toEqual(WEATHER_LAYERS.filter((layer) => layer !== "freshSnow"));
    expect(weatherLayersFor(ACTIVITY_PROFILES.skitouring)).toEqual(
      WEATHER_LAYERS.filter((layer) => layer !== "thunderstorm"),
    );
    expect(weatherLayersFor(ACTIVITY_PROFILES.ice_climbing)).toEqual(["precipitation", "clouds", "gusts", "snowDepth"]);
  });

  it("are per half of the day or per day", () => {
    expect(partsOf("fog")).toEqual(["morning", "afternoon"]);
    expect(partsOf("snowDepth")).toEqual(["day"]);
  });
});

describe("weatherMapPath", () => {
  it("names the version, the day, its part and the layer", () => {
    expect(weatherMapPath(12, { day: "2026-12-15", part: "day", layer: "snowDepth" })).toBe(
      "/api/weather-maps/12/2026-12-15/day/snowDepth",
    );
  });
});
