import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDay } from "./day";
import { rateWeather } from "./rating";
import type { WeatherPointDay } from "./day";

const LIMITS = ACTIVITY_PROFILES.skitouring.weatherLimits;
const CALM = { code: 1, precipitationMm: 0, gustKmh: 20, windChillC: -5 };

function point(name: string, morning: Partial<typeof CALM>, afternoon: Partial<typeof CALM> = {}): WeatherPointDay {
  const day: PointDay = {
    halves: [
      { ...CALM, ...morning },
      { ...CALM, ...afternoon },
    ],
    snowDepthCm: 50,
    freshSnowCm: 0,
  };
  return { kind: "summit", name, elevationM: 2900, forecastPage: null, day };
}

describe("rateWeather", () => {
  it("is good on a calm day, even an overcast one", () => {
    expect(rateWeather([point("Gipfel", { code: 3 })], LIMITS)).toEqual({ rating: "good", reasons: [] });
  });

  it.each([
    ["thunderstorm", { code: 95 }, "poor"],
    ["precipitation", { precipitationMm: 2.1 }, "poor"],
    ["precipitation", { precipitationMm: 0.5 }, "fair"],
    ["gust", { gustKmh: 71 }, "poor"],
    ["gust", { gustKmh: 55 }, "fair"],
    ["cold", { windChillC: -25 }, "poor"],
    ["cold", { windChillC: -16 }, "fair"],
    ["fog", { code: 45 }, "fair"],
  ] as const)("rates %s %j as %s", (cause, values, rating) => {
    const result = rateWeather([point("Gipfel", values)], LIMITS);
    expect(result.rating).toBe(rating);
    expect(result.reasons.map((reason) => reason.cause)).toEqual([cause]);
  });

  it("stays good at the limits themselves", () => {
    expect(rateWeather([point("Gipfel", { precipitationMm: 0.2, gustKmh: 50, windChillC: -14 })], LIMITS).rating).toBe(
      "good",
    );
  });

  it("takes the worst over points and halves, once per cause, worst value first", () => {
    const result = rateWeather(
      [point("Start", { gustKmh: 60 }), point("Gipfel", { gustKmh: 65 }, { gustKmh: 68, code: 45 })],
      LIMITS,
    );
    expect(result.rating).toBe("fair");
    expect(result.reasons.map((reason) => [reason.cause, reason.point.name, reason.value, reason.half])).toEqual([
      ["gust", "Gipfel", 68, 1],
      ["fog", "Gipfel", null, 1],
    ]);
  });
});
