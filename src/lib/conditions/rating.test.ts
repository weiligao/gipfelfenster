import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDanger } from "../avalanche/bulletin";
import { rateConditions, type ConditionsPoint } from "./rating";

/** "Start" is the access point, every other name a summit. */
const point = (
  name: string,
  snowDepthCm: number | null,
  danger: PointDanger | null = null,
  rainBeforeMm: number | null = 0,
  rainEarlierMm: number | null = 0,
): ConditionsPoint => ({
  kind: name === "Start" ? "access-point" : "summit",
  name,
  elevationM: 1500,
  forecastPage: null,
  day: {
    halves: [
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 },
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 },
    ],
    snowDepthCm,
    freshSnowCm: 0,
    rainBeforeMm,
    rainEarlierMm,
    nightMinC: null,
    warmestBeforeC: null,
    warmestEarlierC: null,
    warmestEarliestC: null,
  },
  danger,
});

/** A point with the night's coldest hour and the warmest of the 72 hours before. */
const temperatures = (
  kind: ConditionsPoint["kind"],
  elevationM: number,
  nightMinC: number | null,
  warmest: number | null,
): ConditionsPoint => {
  const base = point("Punkt", null);
  return {
    ...base,
    kind,
    elevationM,
    day: { ...base.day, nightMinC, warmestBeforeC: warmest, warmestEarlierC: warmest, warmestEarliestC: warmest },
  };
};

describe("rateConditions: refreeze and cold spell", () => {
  const HIGH = ACTIVITY_PROFILES.mountaineering;
  const ICE = ACTIVITY_PROFILES.ice_climbing;

  it.each([
    [-1, "good"],
    [0, "fair"],
    [2, "fair"],
    [3, "poor"],
  ] as const)("rates a night at %i °C at the highest point as %s", (nightMinC, rating) => {
    // A warm night down at the hut doesn't count.
    const points = [temperatures("hut", 2500, 8, null), temperatures("summit", 3600, nightMinC, null)];
    const result = rateConditions(points, HIGH);
    expect(result?.rating).toBe(rating);
    if (rating !== "good") {
      expect(result?.reasons[0]).toMatchObject({ cause: "noRefreeze", value: nightMinC, point: { elevationM: 3600 } });
    }
  });

  it("says so when the highest point has no night", () => {
    const points = [temperatures("hut", 2500, -5, null), temperatures("summit", 3600, null, null)];
    expect(rateConditions(points, HIGH)?.unrated).toContain("refreeze");
  });

  it.each([
    [-1, "good"],
    [0, "fair"],
    [3, "poor"],
  ] as const)("rates an icefall whose 72 hours before reached %i °C as %s", (warmest, rating) => {
    // The access point in the valley is warmer than the ice: it doesn't count.
    const points = [temperatures("access-point", 900, null, 10), temperatures("waterfall", 1600, null, warmest)];
    const result = rateConditions(points, ICE);
    expect(result?.rating).toBe(rating);
    if (rating !== "good") {
      expect(result?.reasons[0]).toMatchObject({ cause: "warmSpell", value: warmest });
    }
  });

  it("says so when the 72 hours before aren't known", () => {
    const danger: PointDanger = { regionId: "2224", level: 2, subdivision: null };
    const points = [{ ...temperatures("waterfall", 1600, null, null), danger }];
    expect(rateConditions(points, ICE)?.unrated).toEqual(["coldSpell"]);
  });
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
    expect(rateConditions([point("Gipfel", depth)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("rates thin snow at the access point fair at worst, where the tour needs snow", () => {
    const green = rateConditions([point("Start", 0), point("Gipfel", 120)], ACTIVITY_PROFILES.skitouring);
    expect(green).toMatchObject({ rating: "fair", reasons: [{ cause: "snow", value: 0, point: { name: "Start" } }] });
    const thin = rateConditions([point("Start", 0), point("Gipfel", 10)], ACTIVITY_PROFILES.skitouring);
    expect(thin?.rating).toBe("poor");
    expect(thin?.reasons.map((reason) => reason.point.name)).toEqual(["Gipfel"]);
    // Where snow is a hazard, the access point counts in full.
    expect(rateConditions([point("Start", 25)], ACTIVITY_PROFILES.hiking)?.rating).toBe("poor");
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

  const danger = (level: 1 | 2 | 3 | 4 | 5): PointDanger => ({ regionId: "2224", level, subdivision: null });

  it.each([
    [1, "good"],
    [2, "good"],
    [3, "fair"],
    [4, "poor"],
    [5, "poor"],
  ] as const)("rates the region's avalanche danger %i as %s", (level, rating) => {
    expect(rateConditions([point("Gipfel", 80, danger(level))], ACTIVITY_PROFILES.skitouring)?.rating).toBe(rating);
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
  const level = (value: 1 | 2 | 3 | 4 | 5): PointDanger => ({ regionId: "2224", level: value, subdivision: null });

  it.each([
    ["hiking", 0, "good"],
    ["hiking", 1, "fair"],
    ["hiking", 19, "fair"],
    ["hiking", 20, "poor"],
    ["via_ferrata", 10, "poor"],
    ["rock_climbing", 0, "good"],
    ["rock_climbing", 1, "fair"],
    ["rock_climbing", 5, "poor"],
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
    expect(rateConditions([point("Start", null, null, null)], ACTIVITY_PROFILES.hiking)).toBeNull();
    expect(rateConditions([point("Start", 80, null, null)], ACTIVITY_PROFILES.mountaineering)).toBeNull();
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
    ["hiking", 9.9, "good"],
    ["hiking", 10, "fair"],
    ["hiking", 25, "poor"],
    ["mountaineering", 5, "fair"],
    ["mountaineering", 15, "poor"],
    ["mountain_biking", 4.9, "good"],
    ["mountain_biking", 15, "poor"],
  ] as const)("rates %s with %s mm of rain the day before as %s", (activity, rain, rating) => {
    expect(rateConditions([point("Start", 0, null, rain)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("counts the rain of the 24 hours before those half", () => {
    // 0.5 mm last night, 9 mm the day before: 0.5 + 4.5 = 5 mm, poor on rock.
    const result = rateConditions([point("Start", 0, null, 0.5, 9)], ACTIVITY_PROFILES.rock_climbing);
    expect(result).toMatchObject({ rating: "poor", reasons: [{ cause: "wetGround", value: 5 }], unrated: [] });
  });

  it("names the wettest point for wet ground, after the avalanche danger", () => {
    const result = rateConditions(
      [point("Start", 0, null, 3), point("Klettergebiet", 0, null, 6), point("Gipfel", 0, null, null)],
      ACTIVITY_PROFILES.rock_climbing,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons[0]).toMatchObject({ cause: "wetGround", value: 6, point: { name: "Klettergebiet" } });
  });

  it("rates by the last 24 hours alone where the earlier ones aren't known, and says so", () => {
    const result = rateConditions([point("Start", 0, null, 2, null)], ACTIVITY_PROFILES.rock_climbing);
    expect(result).toMatchObject({
      rating: "fair",
      reasons: [{ cause: "wetGroundDay", value: 2 }],
      unrated: ["wetGroundEarlier"],
    });
  });

  it("says when wet ground can't be rated, instead of leaving it out unseen", () => {
    const result = rateConditions([point("Start", 0, null, null, null)], ACTIVITY_PROFILES.rock_climbing);
    expect(result).toEqual({ rating: "good", reasons: [], unrated: ["wetGround"] });
    // Where the activity doesn't rate wet ground, nothing is missing.
    expect(rateConditions([point("Start", 80, null, null)], ACTIVITY_PROFILES.skitouring)?.unrated).toEqual([]);
  });

  it("ignores the rain before where the activity has no wet-ground limits", () => {
    expect(rateConditions([point("Start", 80, null, 30)], ACTIVITY_PROFILES.skitouring)?.rating).toBe("good");
    expect(rateConditions([point("Start", null, level(2), 30)], ACTIVITY_PROFILES.ice_climbing)?.rating).toBe("good");
  });

  it("ignores the avalanche danger where the activity has no avalanche limits", () => {
    expect(rateConditions([point("Start", 0, level(4))], ACTIVITY_PROFILES.hiking)?.rating).toBe("good");
  });
});
