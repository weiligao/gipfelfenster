import { describe, expect, it } from "vitest";
import type { Half } from "./day";
import { freshSnow, halfSummary, sky } from "./summary";
import type { WeatherPointDay } from "./day";

const point = (name: string, half: Partial<Half>, freshSnowCm: number | null = 0): WeatherPointDay => {
  const values = { code: 0, precipitationMm: 0, gustKmh: 10, windChillC: 0, ...half };
  return {
    kind: "summit",
    name,
    elevationM: 2000,
    day: { halves: [values, values], snowDepthCm: 50, freshSnowCm },
  };
};

describe("sky", () => {
  it.each([
    [0, "clear"],
    [2, "partly"],
    [3, "overcast"],
    [45, "fog"],
    [61, "rain"],
    [73, "snow"],
    [86, "snow"],
    [96, "thunderstorm"],
  ] as const)("shows code %i as %s", (code, expected) => {
    expect(sky(code)).toBe(expected);
  });
});

describe("halfSummary", () => {
  it("takes the worst value of each kind, with its point", () => {
    const summary = halfSummary(
      [
        point("Start", { code: 3, gustKmh: 30, windChillC: -2 }),
        point("Gipfel", { code: 71, gustKmh: 60, windChillC: -18 }),
      ],
      0,
    );
    expect(summary?.sky).toBe("snow");
    expect([summary?.gust.value, summary?.gust.at.name]).toEqual([60, "Gipfel"]);
    expect([summary?.chill.value, summary?.chill.at.name]).toEqual([-18, "Gipfel"]);
  });

  it("is null without points", () => {
    expect(halfSummary([], 0)).toBeNull();
  });
});

describe("freshSnow", () => {
  it("is the most at any point, or null when unknown everywhere", () => {
    expect(freshSnow([point("A", {}, 5), point("B", {}, 12)])).toBe(12);
    expect(freshSnow([point("A", {}, null)])).toBeNull();
  });
});
