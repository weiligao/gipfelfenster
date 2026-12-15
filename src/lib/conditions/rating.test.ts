import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { WeatherPointDay } from "../weather/day";
import { rateConditions } from "./rating";

const point = (name: string, snowDepthCm: number | null): WeatherPointDay => ({
  kind: "access-point",
  name,
  elevationM: 1500,
  forecastPage: null,
  day: {
    halves: [
      { code: 0, precipitationMm: 0, gustKmh: 10, windChillC: 0 },
      { code: 0, precipitationMm: 0, gustKmh: 10, windChillC: 0 },
    ],
    snowDepthCm,
    freshSnowCm: 0,
  },
});

describe("rateConditions", () => {
  it.each([
    ["skitouring", 40, "good"],
    ["skitouring", 39, "fair"],
    ["skitouring", 15, "fair"],
    ["skitouring", 14, "poor"],
    ["snowshoeing", 25, "good"],
    ["snowshoeing", 24, "fair"],
    ["snowshoeing", 9, "poor"],
  ] as const)("rates %s with %i cm as %s", (activity, depth, rating) => {
    expect(rateConditions([point("Start", depth)], ACTIVITY_PROFILES[activity].snow)?.rating).toBe(rating);
  });

  it("goes by the thinnest snow over the points, thinnest first", () => {
    const result = rateConditions(
      [point("Start", 80), point("Gipfel", 12), point("Pass", 10)],
      ACTIVITY_PROFILES.skitouring.snow,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.point.name, reason.value])).toEqual([
      ["Pass", 10],
      ["Gipfel", 12],
    ]);
  });

  it("skips points without a snow depth, and is null without any", () => {
    const snow = ACTIVITY_PROFILES.skitouring.snow;
    expect(rateConditions([point("Start", null), point("Gipfel", 60)], snow)?.rating).toBe("good");
    expect(rateConditions([point("Start", null)], snow)).toBeNull();
  });
});
