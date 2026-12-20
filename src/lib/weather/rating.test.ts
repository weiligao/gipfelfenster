import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDay } from "./day";
import { rateWeather } from "./rating";
import type { WeatherPointDay } from "./day";

const LIMITS = ACTIVITY_PROFILES.skitouring.weatherLimits;
const CALM: PointDay["halves"][0] = { code: 1, rainMmH: 0, rainMeanMmH: 0, gustKmh: 20, windChillC: 5 };

function point(name: string, morning: Partial<typeof CALM>, afternoon: Partial<typeof CALM> = {}): WeatherPointDay {
  const day: PointDay = {
    halves: [
      { ...CALM, ...morning },
      { ...CALM, ...afternoon },
    ],
    snowDepthCm: 50,
    freshSnowCm: 0,
    rainBeforeMm: 0,
    rainEarlierMm: 0,
  };
  return { kind: "summit", name, elevationM: 2900, forecastPage: null, day };
}

describe("rateWeather", () => {
  it("is good on a calm day, even an overcast one", () => {
    expect(rateWeather([point("Gipfel", { code: 3 })], LIMITS)).toEqual({ rating: "good", reasons: [] });
  });

  it.each([
    ["thunderstorm", { code: 95 }, "poor"],
    ["precipitation", { rainMmH: 2.1 }, "poor"],
    ["precipitation", { rainMmH: 0.5 }, "fair"],
    ["precipitation", { rainMmH: 0.1 }, "fair"],
    ["steadyPrecipitation", { rainMeanMmH: 0.6 }, "poor"],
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

  it("stays good at the limits themselves, and without any precipitation", () => {
    expect(
      rateWeather([point("Gipfel", { rainMmH: 0, rainMeanMmH: 0, gustKmh: 50, windChillC: -14 })], LIMITS).rating,
    ).toBe("good");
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

describe("rateWeather with an activity's limits", () => {
  it("leaves out a cause whose limit is null, and fog where it doesn't count", () => {
    const rock = ACTIVITY_PROFILES.rock_climbing.weatherLimits;
    // Rock climbing has no limit for the average: its wettest hour already counts any rain.
    const drizzle = point("Wand", { rainMmH: 0.4, rainMeanMmH: 0.6, code: 45 });
    expect(rateWeather([drizzle], rock)).toEqual({
      rating: "fair",
      reasons: [expect.objectContaining({ cause: "precipitation" })],
    });
    expect(rateWeather([drizzle], LIMITS).reasons.map((r) => r.cause)).toEqual(["steadyPrecipitation"]);
  });

  it("rates by each activity's own limits", () => {
    const rain = [point("Gipfel", { rainMmH: 0.8 })];
    expect(rateWeather(rain, LIMITS).rating).toBe("fair");
    expect(rateWeather(rain, ACTIVITY_PROFILES.rock_climbing.weatherLimits).rating).toBe("poor");
    expect(
      rateWeather([point("Gipfel", { windChillC: 5 }, { windChillC: 5 })], ACTIVITY_PROFILES.hiking.weatherLimits)
        .rating,
    ).toBe("good");
  });

  it("rates any precipitation fair for every activity", () => {
    for (const profile of Object.values(ACTIVITY_PROFILES)) {
      const result = rateWeather([point("Gipfel", { rainMmH: 0.1, rainMeanMmH: 0.03 })], profile.weatherLimits);
      expect(result).toMatchObject({ rating: "fair", reasons: [{ cause: "precipitation", value: 0.1 }] });
    }
  });

  it("rates a long drizzle poor by its average, and a single shower by its wettest hour", () => {
    const hiking = ACTIVITY_PROFILES.hiking.weatherLimits;
    // 1.1 mm every hour: no hour is wet enough to be poor, the average is.
    const drizzle = rateWeather([point("Gipfel", { rainMmH: 1.1, rainMeanMmH: 1.1 })], hiking);
    expect(drizzle).toMatchObject({ rating: "poor", reasons: [{ cause: "steadyPrecipitation", value: 1.1 }] });
    // 0.4 mm every hour: fair, by the wettest hour.
    const light = rateWeather([point("Gipfel", { rainMmH: 0.4, rainMeanMmH: 0.4 })], hiking);
    expect(light).toMatchObject({ rating: "fair", reasons: [{ cause: "precipitation", value: 0.4 }] });
    // One hour of 2.1 mm in a dry morning of four hours.
    const shower = rateWeather([point("Gipfel", { rainMmH: 2.1, rainMeanMmH: 0.53 })], hiking);
    expect(shower).toMatchObject({ rating: "poor", reasons: [{ cause: "precipitation", value: 2.1 }] });
  });

  it("rates rock climbing in the cold", () => {
    const rock = ACTIVITY_PROFILES.rock_climbing.weatherLimits;
    expect(rateWeather([point("Wand", { windChillC: 4 })], rock).rating).toBe("good");
    expect(rateWeather([point("Wand", { windChillC: 3 })], rock).rating).toBe("fair");
    expect(rateWeather([point("Wand", { windChillC: -3 })], rock).rating).toBe("poor");
  });

  it("leaves out the average of a row stored before it", () => {
    expect(rateWeather([point("Gipfel", { rainMeanMmH: null })], LIMITS).rating).toBe("good");
  });

  it("rates a thunderstorm poor for every activity", () => {
    for (const profile of Object.values(ACTIVITY_PROFILES)) {
      expect(rateWeather([point("Gipfel", {}, { code: 96 })], profile.weatherLimits).rating).toBe("poor");
    }
  });
});
