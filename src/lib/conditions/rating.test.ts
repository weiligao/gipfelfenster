import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDanger } from "../avalanche/danger";
import { rateConditions, type ConditionsPoint } from "./rating";

const point = (
  name: string,
  snowDepthCm: number | null,
  danger: PointDanger | null = null,
  rainBeforeMm: number | null = 0,
): ConditionsPoint => ({
  kind: "access-point",
  name,
  elevationM: 1500,
  forecastPage: null,
  day: {
    halves: [
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0 },
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0 },
    ],
    snowDepthCm,
    freshSnowCm: 0,
    rainBeforeMm,
  },
  danger,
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
    expect(rateConditions([point("Start", depth)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("goes by the thinnest snow over the points, thinnest first", () => {
    const result = rateConditions(
      [point("Start", 80), point("Gipfel", 12), point("Pass", 10)],
      ACTIVITY_PROFILES.skitouring,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.point.name, reason.value])).toEqual([
      ["Pass", 10],
      ["Gipfel", 12],
    ]);
  });

  it("skips points without a snow depth, and is null without any", () => {
    const snow = ACTIVITY_PROFILES.skitouring;
    expect(rateConditions([point("Start", null), point("Gipfel", 60)], snow)?.rating).toBe("good");
    expect(rateConditions([point("Start", null)], snow)).toBeNull();
  });

  const danger = (level: 1 | 2 | 3 | 4 | 5, inZone = true): PointDanger => ({
    regionId: "2224",
    level,
    subdivision: null,
    inZone,
    ratedLevel: inZone ? level : (Math.max(1, level - 1) as 1 | 2 | 3 | 4),
  });

  it.each([
    [1, "good"],
    [2, "good"],
    [3, "fair"],
    [4, "poor"],
    [5, "poor"],
  ] as const)("rates avalanche danger %i in the core zone as %s", (level, rating) => {
    expect(rateConditions([point("Gipfel", 80, danger(level))], ACTIVITY_PROFILES.skitouring)?.rating).toBe(rating);
  });

  it("rates the region's level one lower outside the core zone", () => {
    const result = rateConditions([point("Gipfel", 80, danger(3, false))], ACTIVITY_PROFILES.skitouring);
    expect(result?.rating).toBe("good");
    const high = rateConditions([point("Gipfel", 80, danger(4, false))], ACTIVITY_PROFILES.skitouring);
    expect(high?.rating).toBe("fair");
    expect(high?.reasons[0]).toMatchObject({ cause: "avalancheOutside", value: 4 });
  });

  it("puts the highest danger before thin snow at the same rating", () => {
    const result = rateConditions(
      [point("Start", 20, danger(2)), point("Gipfel", 80, danger(3))],
      ACTIVITY_PROFILES.skitouring,
    );
    expect(result?.rating).toBe("fair");
    expect(result?.reasons.map((reason) => [reason.cause, reason.point.name])).toEqual([
      ["avalanche", "Gipfel"],
      ["snow", "Start"],
    ]);
  });

  it("leaves the danger out where the activity has no avalanche limits", () => {
    const result = rateConditions([point("Gipfel", 80, danger(4))], {
      ...ACTIVITY_PROFILES.skitouring,
      avalanche: null,
    });
    expect(result?.rating).toBe("good");
  });
});

describe("rateConditions where snow is a hazard or not rated", () => {
  const level = (value: 1 | 2 | 3 | 4 | 5): PointDanger => ({
    regionId: "2224",
    level: value,
    subdivision: null,
    inZone: true,
    ratedLevel: value,
  });

  it.each([
    ["hiking", 0, "good"],
    ["hiking", 1, "fair"],
    ["hiking", 19, "fair"],
    ["hiking", 20, "poor"],
    ["via_ferrata", 10, "poor"],
    ["rock_climbing", 0, "good"],
    ["rock_climbing", 1, "poor"],
  ] as const)("rates %s with %i cm as %s", (activity, depth, rating) => {
    expect(rateConditions([point("Gipfel", depth)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("goes by the deepest snow, deepest first", () => {
    const result = rateConditions(
      [point("Start", 0), point("Pass", 21), point("Gipfel", 25)],
      ACTIVITY_PROFILES.hiking,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.point.name, reason.value])).toEqual([
      ["Gipfel", 25],
      ["Pass", 21],
    ]);
  });

  it("is null when nothing is known", () => {
    expect(rateConditions([point("Start", null)], ACTIVITY_PROFILES.hiking)).toBeNull();
    expect(rateConditions([point("Start", 80)], ACTIVITY_PROFILES.mountaineering)).toBeNull();
  });

  it("rates alpine tours and icefalls by the avalanche danger only", () => {
    for (const activity of ["mountaineering", "ice_climbing"] as const) {
      const result = rateConditions([point("Start", 0, level(4)), point("Gipfel", null)], ACTIVITY_PROFILES[activity]);
      expect(result?.rating).toBe("poor");
      expect(result?.reasons.map((reason) => reason.cause)).toEqual(["avalanche"]);
    }
  });

  it.each([
    ["via_ferrata", 1.9, "good"],
    ["via_ferrata", 2, "fair"],
    ["via_ferrata", 10, "poor"],
    ["rock_climbing", 0.9, "good"],
    ["rock_climbing", 1, "fair"],
    ["rock_climbing", 5, "poor"],
  ] as const)("rates %s with %s mm of rain the day before as %s", (activity, rain, rating) => {
    expect(rateConditions([point("Start", 0, null, rain)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("names the wettest point for wet rock, after the avalanche danger", () => {
    const result = rateConditions(
      [point("Start", 0, null, 3), point("Klettergebiet", 0, null, 6), point("Gipfel", 30, null, null)],
      ACTIVITY_PROFILES.rock_climbing,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons[0]).toMatchObject({ cause: "wetRock", value: 6, point: { name: "Klettergebiet" } });
  });

  it("ignores the rain before where the activity has no wet-rock limits", () => {
    expect(rateConditions([point("Start", 0, null, 30)], ACTIVITY_PROFILES.hiking)?.rating).toBe("good");
    expect(rateConditions([point("Start", 80, null, 30)], ACTIVITY_PROFILES.skitouring)?.rating).toBe("good");
  });

  it("ignores the avalanche danger where the activity has no avalanche limits", () => {
    expect(rateConditions([point("Start", 0, level(4))], ACTIVITY_PROFILES.hiking)?.rating).toBe("good");
  });
});
