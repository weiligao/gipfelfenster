import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { PointDanger } from "../avalanche/bulletin";
import type { IceDays } from "../weather/day";
import { CARRY_M, rateConditions as rate, type ConditionsPoint } from "./rating";

/** Without a known lowest waypoint, unless given. */
const rateConditions = (
  points: Parameters<typeof rate>[0],
  limits: Parameters<typeof rate>[1],
  lowestM: number | null = null,
) => rate(points, limits, lowestM);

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
  day: {
    halves: [
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 },
      { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 },
    ],
    snowDepthCm,
    freshSnowCm: 0,
    rainBeforeMm,
    rainEarlierMm,
    iceDays: null,
  },
  danger,
});

/** A point with its ice days in a row. */
const icePoint = (kind: ConditionsPoint["kind"], iceDays: IceDays | null): ConditionsPoint => {
  const base = point("Punkt", null);
  return { ...base, kind, day: { ...base.day, iceDays } };
};

describe("rateConditions: cold spell", () => {
  const ICE = ACTIVITY_PROFILES.ice_climbing;
  const danger: PointDanger = { regionId: "2224", level: 2, subdivision: null };

  it.each([
    [7, "good"],
    [6, "fair"],
    [4, "fair"],
    [3, "poor"],
    [0, "poor"],
  ] as const)("rates a waterfall with %i ice days in a row as %s", (count, rating) => {
    // A thaw down at the access point doesn't count: only the waterfall does.
    const points = [
      icePoint("access-point", { count: 0, complete: true }),
      icePoint("waterfall", { count, complete: true }),
    ];
    const result = rateConditions(points, ICE);
    expect(result?.rating).toBe(rating);
    if (rating !== "good") {
      expect(result?.reasons[0]).toMatchObject({ cause: "iceDays", value: count });
    }
  });

  it("rates a count that reaches days not known only once it is long enough", () => {
    const long = rateConditions([icePoint("waterfall", { count: 7, complete: false })], ICE);
    expect(long).toMatchObject({ rating: "good", unrated: [] });
    const short = [{ ...icePoint("waterfall", { count: 5, complete: false }), danger }];
    expect(rateConditions(short, ICE)).toMatchObject({ rating: "good", unrated: ["coldSpell"] });
  });

  it("rates a crag like a waterfall, but not a summit above the ice", () => {
    const points = [icePoint("summit", { count: 7, complete: true }), icePoint("crag", { count: 1, complete: true })];
    expect(rateConditions(points, ICE)).toMatchObject({
      rating: "poor",
      reasons: [{ cause: "iceDays", value: 1, point: { kind: "crag" } }],
    });
  });

  it("says so when the tour has no waterfall or crag", () => {
    const points = [{ ...icePoint("summit", { count: 7, complete: true }), danger }];
    expect(rateConditions(points, ICE)?.unrated).toEqual(["coldSpellNoClimbPoint"]);
  });
});

describe("rateConditions", () => {
  it.each([
    ["skitouring", 50, "good"],
    ["skitouring", 49, "fair"],
    ["skitouring", 25, "fair"],
    ["skitouring", 24, "poor"],
    ["snowshoeing", 30, "good"],
    ["snowshoeing", 29, "fair"],
    ["snowshoeing", 15, "fair"],
    ["snowshoeing", 14, "poor"],
  ] as const)("rates %s with %i cm as %s", (activity, depth, rating) => {
    expect(rateConditions([point("Gipfel", depth)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("doesn't rate the snow on a winter hiking trail, only the avalanche danger", () => {
    const winter = ACTIVITY_PROFILES.winter_hiking;
    const danger = (level: 2 | 3): PointDanger => ({ regionId: "2224", level, subdivision: null });
    for (const depth of [0, 5, 200, null]) {
      expect(rateConditions([point("Start", depth, danger(2))], winter)?.rating).toBe("good");
      expect(rateConditions([point("Start", depth, danger(3))], winter)).toMatchObject({
        rating: "poor",
        reasons: [{ cause: "avalanche" }],
        flagged: [{ cause: "avalanche" }],
      });
      expect(rateConditions([point("Start", depth)], winter)).toBeNull();
    }
  });

  it("rates thin snow up to 300 m above the lowest waypoint fair at worst, whatever its kind", () => {
    const ski = ACTIVITY_PROFILES.skitouring;
    const at = (elevationM: number | null, kind: ConditionsPoint["kind"]) =>
      rateConditions([{ ...point("Unterwegs", 0), elevationM, kind }, point("Gipfel", 120)], ski, 1500)?.rating;
    const kinds = ["access-point", "stop", "lift", "place", "hut"] as const;
    expect(kinds.map((kind) => at(1500 + CARRY_M, kind))).toEqual(kinds.map(() => "fair"));
    expect(kinds.map((kind) => at(1501 + CARRY_M, kind))).toEqual(kinds.map(() => "poor"));
  });

  it("counts thin snow in full when the lowest waypoint isn't known, but not at a start without an elevation", () => {
    const ski = ACTIVITY_PROFILES.skitouring;
    expect(rateConditions([point("Gipfel", 0)], ski)?.rating).toBe("poor");
    expect(rateConditions([{ ...point("Start", 0), elevationM: null }], ski)?.rating).toBe("fair");
  });

  it("counts snow in full at the lowest waypoint too where it is a hazard", () => {
    expect(rateConditions([point("Start", 10)], ACTIVITY_PROFILES.hiking, 1500)?.rating).toBe("poor");
  });

  it("goes by the thinnest snow over the points, thinnest first", () => {
    const result = rateConditions(
      [point("Start", 80), point("Gipfel", 22), point("Pass", 20)],
      ACTIVITY_PROFILES.skitouring,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.point.name, reason.value])).toEqual([
      ["Pass", 20],
      ["Gipfel", 22],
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
    [3, "poor"],
    [4, "poor"],
    [5, "poor"],
  ] as const)("rates the region's avalanche danger %i as %s", (level, rating) => {
    expect(rateConditions([point("Gipfel", 80, danger(level))], ACTIVITY_PROFILES.skitouring)?.rating).toBe(rating);
  });

  it("puts the highest danger before thin snow at the same rating", () => {
    const result = rateConditions(
      [point("Start", 80, danger(2)), point("Gipfel", 20, danger(3))],
      ACTIVITY_PROFILES.skitouring,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.cause, reason.point.name])).toEqual([
      ["avalanche", "Gipfel"],
      ["snow", "Gipfel"],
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
    ["hiking", 9, "fair"],
    ["hiking", 10, "poor"],
    ["via_ferrata", 4, "fair"],
    ["via_ferrata", 5, "poor"],
    ["rock_climbing", 0, "good"],
    ["rock_climbing", 1, "poor"],
    ["cycling", 1, "fair"],
    ["cycling", 5, "poor"],
    ["mountain_biking", 4, "fair"],
    ["mountain_biking", 5, "poor"],
  ] as const)("rates %s with %i cm as %s", (activity, depth, rating) => {
    expect(rateConditions([point("Gipfel", depth)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("goes by the deepest snow, deepest first", () => {
    const result = rateConditions(
      [point("Start", 0), point("Pass", 11), point("Gipfel", 25)],
      ACTIVITY_PROFILES.hiking,
    );
    expect(result?.rating).toBe("poor");
    expect(result?.reasons.map((reason) => [reason.point.name, reason.value])).toEqual([
      ["Gipfel", 25],
      ["Pass", 11],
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
    ["via_ferrata", 0.9, "good"],
    ["via_ferrata", 1, "fair"],
    ["via_ferrata", 5, "poor"],
    ["rock_climbing", 0.9, "good"],
    ["rock_climbing", 1, "fair"],
    ["rock_climbing", 2.9, "fair"],
    ["rock_climbing", 3, "poor"],
    ["hiking", 4.9, "good"],
    ["hiking", 5, "fair"],
    ["hiking", 15, "poor"],
    ["mountaineering", 1.9, "good"],
    ["mountaineering", 2, "fair"],
    ["mountaineering", 10, "poor"],
    ["cycling", 20, "good"],
    ["mountain_biking", 2.9, "good"],
    ["mountain_biking", 3, "fair"],
    ["mountain_biking", 10, "poor"],
  ] as const)("rates %s with %s mm of rain the day before as %s", (activity, rain, rating) => {
    expect(rateConditions([point("Start", 0, null, rain)], ACTIVITY_PROFILES[activity])?.rating).toBe(rating);
  });

  it("counts the rain of the 24 hours before those half", () => {
    // 0.5 mm last night, 5 mm the day before: 0.5 + 2.5 = 3 mm, poor on rock.
    const result = rateConditions([point("Start", 0, null, 0.5, 5)], ACTIVITY_PROFILES.rock_climbing);
    expect(result).toMatchObject({ rating: "poor", reasons: [{ cause: "wetGround", value: 3 }], unrated: [] });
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
    expect(result).toEqual({ rating: "good", reasons: [], flagged: [], unrated: ["wetGround"] });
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
