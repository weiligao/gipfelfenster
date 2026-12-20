import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDay } from "./day";
import { rateWeather } from "./rating";
import type { WeatherPointDay } from "./day";

const LIMITS = ACTIVITY_PROFILES.skitouring.weatherLimits;
const CALM: PointDay["halves"][0] = { code: 1, rainMmH: 0, gustKmh: 20, windChillC: 5, maxTempC: 10 };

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
    ["precipitation", { rainMmH: 2.1 }, "poor"],
    ["precipitation", { rainMmH: 0.5 }, "fair"],
    ["precipitation", { rainMmH: 0.1 }, "fair"],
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
    expect(rateWeather([point("Gipfel", { rainMmH: 0, gustKmh: 50, windChillC: -14 })], LIMITS).rating).toBe("good");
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
  const limitsOf = (activity: keyof typeof ACTIVITY_PROFILES) => ACTIVITY_PROFILES[activity].weatherLimits;

  it("leaves out fog where it doesn't count", () => {
    expect(rateWeather([point("Wand", { code: 45 })], limitsOf("rock_climbing")).rating).toBe("good");
  });

  it("rates by each activity's own limits", () => {
    const rain = [point("Gipfel", { rainMmH: 0.8 })];
    expect(rateWeather(rain, LIMITS).rating).toBe("fair");
    expect(rateWeather(rain, limitsOf("rock_climbing")).rating).toBe("poor");
    expect(rateWeather([point("Gipfel", { windChillC: 5 }, { windChillC: 5 })], limitsOf("hiking")).rating).toBe(
      "good",
    );
  });

  it("rates any precipitation poor on rock, ice, via ferratas and alpine tours", () => {
    for (const activity of ["rock_climbing", "ice_climbing", "via_ferrata", "mountaineering"] as const) {
      const result = rateWeather([point("Gipfel", { rainMmH: 0.1 })], limitsOf(activity));
      expect(result).toMatchObject({ rating: "poor", reasons: [{ cause: "precipitation", value: 0.1 }] });
    }
  });

  it("rates any precipitation fair on the other tours, poor above their limit", () => {
    for (const activity of ["skitouring", "snowshoeing", "hiking", "mountain_biking"] as const) {
      const result = rateWeather([point("Gipfel", { rainMmH: 0.1 })], limitsOf(activity));
      expect(result).toMatchObject({ rating: "fair", reasons: [{ cause: "precipitation", value: 0.1 }] });
    }
    expect(rateWeather([point("Gipfel", { rainMmH: 2 })], limitsOf("hiking")).rating).toBe("fair");
    expect(rateWeather([point("Gipfel", { rainMmH: 2.1 })], limitsOf("hiking")).rating).toBe("poor");
  });

  it("rates rock climbing in the cold", () => {
    const rock = limitsOf("rock_climbing");
    expect(rateWeather([point("Wand", { windChillC: 4 })], rock).rating).toBe("good");
    expect(rateWeather([point("Wand", { windChillC: 3 })], rock).rating).toBe("fair");
    expect(rateWeather([point("Wand", { windChillC: -3 })], rock).rating).toBe("poor");
  });

  it("rates a thunderstorm poor on summer tours, not on winter tours", () => {
    for (const activity of ["hiking", "via_ferrata", "mountaineering", "rock_climbing", "mountain_biking"] as const) {
      expect(rateWeather([point("Gipfel", {}, { code: 96 })], limitsOf(activity)).rating).toBe("poor");
    }
    for (const activity of ["skitouring", "snowshoeing", "ice_climbing"] as const) {
      expect(rateWeather([point("Gipfel", {}, { code: 96 })], limitsOf(activity))).toEqual({
        rating: "good",
        reasons: [],
      });
    }
  });

  it("rates heat on summer tours below the high mountains", () => {
    const hiking = limitsOf("hiking");
    expect(rateWeather([point("Start", { maxTempC: 28 })], hiking).rating).toBe("good");
    expect(rateWeather([point("Start", {}, { maxTempC: 29 })], hiking)).toMatchObject({
      rating: "fair",
      reasons: [{ cause: "heat", value: 29, half: 1 }],
    });
    expect(rateWeather([point("Start", { maxTempC: 33 })], hiking).rating).toBe("poor");
    for (const activity of ["skitouring", "snowshoeing", "ice_climbing", "mountaineering"] as const) {
      expect(rateWeather([point("Start", { maxTempC: 33 })], limitsOf(activity)).rating).toBe("good");
    }
  });

  it("leaves out the heat of a row stored before it", () => {
    expect(rateWeather([point("Start", { maxTempC: null })], limitsOf("hiking")).rating).toBe("good");
  });
});
