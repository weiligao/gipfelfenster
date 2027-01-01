import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDay } from "./day";
import { rateWeather } from "./rating";
import type { WeatherPointDay } from "./day";

const LIMITS = ACTIVITY_PROFILES.skitouring.weatherLimits;
const CALM: PointDay["halves"][0] = { code: 1, rainMmH: 0, gustKmh: 20, windChillC: 10, maxTempC: 10, maxLpi: 0 };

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
    iceDays: null,
  };
  return { kind: "summit", name, elevationM: 2900, forecastPage: null, day };
}

describe("rateWeather", () => {
  it("is good on a calm day, even an overcast one", () => {
    expect(rateWeather([point("Gipfel", { code: 3 })], LIMITS)).toEqual({ rating: "good", reasons: [], flagged: [] });
  });

  it.each([
    ["precipitation", { rainMmH: 0.6 }, "poor"],
    ["precipitation", { rainMmH: 0.5 }, "fair"],
    ["precipitation", { rainMmH: 0.1 }, "fair"],
    ["gust", { gustKmh: 51 }, "poor"],
    ["gust", { gustKmh: 31 }, "fair"],
    ["cold", { windChillC: -20 }, "poor"],
    ["cold", { windChillC: -10 }, "fair"],
    ["fog", { code: 45 }, "fair"],
  ] as const)("rates %s %j as %s", (cause, values, rating) => {
    const result = rateWeather([point("Gipfel", values)], LIMITS);
    expect(result.rating).toBe(rating);
    expect(result.reasons.map((reason) => reason.cause)).toEqual([cause]);
  });

  it("stays good at the limits themselves, and without any precipitation", () => {
    expect(rateWeather([point("Gipfel", { rainMmH: 0, gustKmh: 30, windChillC: -9 })], LIMITS).rating).toBe("good");
  });

  it("takes the worst over points and halves, once per cause, worst value first", () => {
    const result = rateWeather(
      [point("Start", { gustKmh: 35 }), point("Gipfel", { gustKmh: 40 }, { gustKmh: 45, code: 45 })],
      LIMITS,
    );
    expect(result.rating).toBe("fair");
    expect(result.reasons.map((reason) => [reason.cause, reason.point.name, reason.value, reason.half])).toEqual([
      ["gust", "Gipfel", 45, 1],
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
    const rain = [point("Gipfel", { rainMmH: 0.4 })];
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
    for (const activity of ["skitouring", "snowshoeing", "hiking", "cycling", "mountain_biking"] as const) {
      const result = rateWeather([point("Gipfel", { rainMmH: 0.1 })], limitsOf(activity));
      expect(result).toMatchObject({ rating: "fair", reasons: [{ cause: "precipitation", value: 0.1 }] });
    }
    for (const [activity, poorAbove] of [
      ["skitouring", 0.5],
      ["snowshoeing", 0.5],
      ["hiking", 1],
      ["cycling", 1],
      ["mountain_biking", 1],
    ] as const) {
      expect(rateWeather([point("Gipfel", { rainMmH: poorAbove })], limitsOf(activity)).rating).toBe("fair");
      expect(rateWeather([point("Gipfel", { rainMmH: poorAbove + 0.1 })], limitsOf(activity)).rating).toBe("poor");
    }
  });

  it("rates rock climbing in the cold", () => {
    const rock = limitsOf("rock_climbing");
    expect(rateWeather([point("Wand", { windChillC: 6 })], rock).rating).toBe("good");
    expect(rateWeather([point("Wand", { windChillC: 5 })], rock).rating).toBe("fair");
    expect(rateWeather([point("Wand", { windChillC: 0 })], rock).rating).toBe("poor");
  });

  it("rates a thunderstorm poor on summer tours, not on winter tours", () => {
    for (const activity of [
      "hiking",
      "via_ferrata",
      "mountaineering",
      "rock_climbing",
      "cycling",
      "mountain_biking",
    ] as const) {
      expect(rateWeather([point("Gipfel", {}, { code: 96 })], limitsOf(activity)).rating).toBe("poor");
    }
    for (const activity of ["skitouring", "snowshoeing", "ice_climbing"] as const) {
      expect(rateWeather([point("Gipfel", {}, { code: 96 })], limitsOf(activity))).toEqual({
        rating: "good",
        reasons: [],
        flagged: [],
      });
    }
  });

  it("rates a possible thunderstorm fair by the lightning potential, a likely one poor by the weather code", () => {
    const hiking = limitsOf("hiking");
    expect(rateWeather([point("Gipfel", { maxLpi: 0 })], hiking).rating).toBe("good");
    expect(rateWeather([point("Gipfel", {}, { maxLpi: 0.2 })], hiking)).toEqual({
      rating: "fair",
      reasons: [expect.objectContaining({ cause: "thunderstormRisk", value: 0.2, half: 1 })],
      flagged: [expect.objectContaining({ cause: "thunderstormRisk", value: 0.2, half: 1 })],
    });
    expect(rateWeather([point("Gipfel", { maxLpi: 1.2, code: 95 })], hiking)).toMatchObject({
      rating: "poor",
      reasons: [{ cause: "thunderstorm", value: 1.2 }],
    });
    // The weather code alone says likely: a potential without it is possible, whatever its rounding.
    expect(rateWeather([point("Gipfel", { maxLpi: 1 })], hiking).reasons.map((r) => r.cause)).toEqual([
      "thunderstormRisk",
    ]);
    // A row stored before the lightning potential: the weather code still tells a likely one.
    expect(rateWeather([point("Gipfel", { maxLpi: null, code: 95 })], hiking).rating).toBe("poor");
    expect(rateWeather([point("Gipfel", { maxLpi: null })], hiking).rating).toBe("good");
    // Not on winter tours.
    expect(rateWeather([point("Gipfel", { maxLpi: 0.5 })], LIMITS).rating).toBe("good");
  });

  it("rates a possible thunderstorm poor where you can't get away quickly", () => {
    for (const activity of ["via_ferrata", "rock_climbing", "mountaineering"] as const) {
      expect(rateWeather([point("Gipfel", { maxLpi: 0.1 })], limitsOf(activity))).toMatchObject({
        rating: "poor",
        reasons: [{ cause: "thunderstormRisk", value: 0.1 }],
      });
    }
    for (const activity of ["hiking", "mountain_biking"] as const) {
      expect(rateWeather([point("Gipfel", { maxLpi: 0.1 })], limitsOf(activity)).rating).toBe("fair");
    }
  });

  it("rates gusts stricter on cables, rock and ice", () => {
    for (const activity of ["via_ferrata", "rock_climbing", "ice_climbing", "mountaineering"] as const) {
      expect(rateWeather([point("Gipfel", { gustKmh: 25 })], limitsOf(activity)).rating).toBe("good");
      expect(rateWeather([point("Gipfel", { gustKmh: 26 })], limitsOf(activity)).rating).toBe("fair");
      expect(rateWeather([point("Gipfel", { gustKmh: 41 })], limitsOf(activity)).rating).toBe("poor");
    }
    for (const activity of ["skitouring", "snowshoeing", "hiking", "mountain_biking"] as const) {
      expect(rateWeather([point("Gipfel", { gustKmh: 30 })], limitsOf(activity)).rating).toBe("good");
      expect(rateWeather([point("Gipfel", { gustKmh: 31 })], limitsOf(activity)).rating).toBe("fair");
      expect(rateWeather([point("Gipfel", { gustKmh: 41 })], limitsOf(activity)).rating).toBe("fair");
      expect(rateWeather([point("Gipfel", { gustKmh: 51 })], limitsOf(activity)).rating).toBe("poor");
    }
  });

  it("rates the wind chill poor well before bare skin freezes within half an hour (from −28)", () => {
    expect(rateWeather([point("Gipfel", { windChillC: -19 })], LIMITS).rating).toBe("fair");
    expect(rateWeather([point("Gipfel", { windChillC: -20 })], LIMITS).rating).toBe("poor");
    expect(rateWeather([point("Gipfel", { windChillC: -20 })], limitsOf("mountaineering")).rating).toBe("poor");
    expect(rateWeather([point("Gipfel", { windChillC: -15 })], limitsOf("hiking")).rating).toBe("poor");
    expect(rateWeather([point("Gipfel", { windChillC: -15 })], limitsOf("ice_climbing")).rating).toBe("fair");
    expect(rateWeather([point("Gipfel", { windChillC: -25 })], limitsOf("ice_climbing")).rating).toBe("poor");
  });

  it("rates heat on summer tours below the high mountains", () => {
    const hiking = limitsOf("hiking");
    expect(rateWeather([point("Start", { maxTempC: 26, maxLpi: 0 })], hiking).rating).toBe("good");
    expect(rateWeather([point("Start", {}, { maxTempC: 27, maxLpi: 0 })], hiking)).toMatchObject({
      rating: "fair",
      reasons: [{ cause: "heat", value: 27, half: 1 }],
    });
    expect(rateWeather([point("Start", { maxTempC: 30, maxLpi: 0 })], hiking).rating).toBe("fair");
    expect(rateWeather([point("Start", { maxTempC: 31, maxLpi: 0 })], hiking).rating).toBe("poor");
    for (const activity of ["skitouring", "snowshoeing", "ice_climbing", "mountaineering"] as const) {
      expect(rateWeather([point("Start", { maxTempC: 33, maxLpi: 0 })], limitsOf(activity)).rating).toBe("good");
    }
  });

  it("leaves out the heat of a row stored before it", () => {
    expect(rateWeather([point("Start", { maxTempC: null })], limitsOf("hiking")).rating).toBe("good");
  });
});

describe("rateWeather: flagged values", () => {
  it("keeps every fair and poor value, at every point and half, below the rating's level too", () => {
    const result = rateWeather(
      [point("Start", { gustKmh: 45 }), point("Gipfel", { gustKmh: 65 }, { rainMmH: 0.2 })],
      LIMITS,
    );
    expect(result.rating).toBe("poor");
    expect(result.reasons.map((reason) => reason.cause)).toEqual(["gust"]);
    expect(result.flagged.map((reason) => [reason.cause, reason.rating, reason.point.name, reason.half])).toEqual([
      ["gust", "poor", "Gipfel", 0],
      ["gust", "fair", "Start", 0],
      ["precipitation", "fair", "Gipfel", 1],
    ]);
  });
});
