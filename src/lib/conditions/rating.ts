import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { AvalancheLimits, ColdSpellLimits, SnowLimits, WetGroundLimits } from "../activities";
import type { PointDanger } from "../avalanche/bulletin";
import type { WeatherPointDay } from "../weather/day";

/**
 * snow: the snow depth. avalanche: the region's danger level in the bulletin.
 * wetGround: the rain of the 24 hours before plus half of the 24 before those, mm;
 * wetGroundDay: the rain of the 24 hours before alone, where the earlier 24 aren't known.
 * iceDays: the ice days in a row before the tour where the climbing is (`isClimbPoint`).
 */
export type ConditionsCause = "snow" | "avalanche" | "wetGround" | "wetGroundDay" | "iceDays";

/**
 * What the activity rates but the forecast doesn't tell for the tour: wetGround, no rain before
 * at any point; wetGroundEarlier, only the last 24 hours of it at some point; coldSpell, the ice
 * days before aren't counted far enough back where the climbing is; coldSpellNoClimbPoint, the
 * tour has no waterfall or crag among its waypoints.
 */
type UnratedCause = "wetGround" | "wetGroundEarlier" | "coldSpell" | "coldSpellNoClimbPoint";

export type RatedConditions = Rated<ConditionsCause> & { unrated: UnratedCause[] };

/** A place of the tour with its forecast and, where a bulletin covers it, the avalanche danger. */
export type ConditionsPoint = Pick<WeatherPointDay, "name" | "elevationM" | "day"> & {
  kind: RatingReason<ConditionsCause>["point"]["kind"];
  danger: PointDanger | null;
};

/**
 * Where the climbing is, so where an icefall's temperature counts: a waterfall, or a crag
 * (Camptocamp's `climbing_outdoor`), which on ice routes lies within the climb's elevations. A
 * summit is often hundreds of meters above the ice and colder, an access point below it and
 * warmer.
 */
export function isClimbPoint(point: Pick<ConditionsPoint, "kind">): boolean {
  return point.kind === "waterfall" || point.kind === "crag";
}

/**
 * How far above the tour's lowest waypoint thin snow is fair at worst, in meters: about an hour of
 * carrying skis or snowshoes from a green valley up to the snow (an estimate).
 */
export const CARRY_M = 300;

/**
 * Whether thin snow at a point only means carrying the skis a bit. Without `lowestM` that isn't
 * known, except at a start without an elevation (it can lie abroad, outside the elevation model).
 */
function isCarry({ kind, elevationM }: Pick<ConditionsPoint, "kind" | "elevationM">, lowestM: number | null): boolean {
  if (elevationM === null) {
    return kind === "access-point";
  }
  return lowestM !== null && elevationM <= lowestM + CARRY_M;
}

function byLimits(value: number, fairFrom: number, poorFrom: number): Rating {
  if (value >= poorFrom) {
    return "poor";
  }
  return value >= fairFrom ? "fair" : "good";
}

/**
 * The rating of a snow depth: thin snow is bad where the tour needs it, deep snow where it's a
 * hazard. Where it's needed, thin snow low on the tour (`isCarry`) is fair at worst.
 */
function snowRating(depth: number, limits: SnowLimits, carry: boolean): Rating {
  if (limits.kind === "hazard") {
    return byLimits(depth, limits.fairFromCm, limits.poorFromCm);
  }
  if (depth >= limits.goodFromCm) {
    return "good";
  }
  return depth >= limits.fairFromCm || carry ? "fair" : "poor";
}

/** The wet ground a day rates: the rain of the last 24 hours, plus half of the 24 before where known. */
export function wetness(day: ConditionsPoint["day"]): { cause: ConditionsCause; value: number } | null {
  if (day.rainBeforeMm === null) {
    return null;
  }
  if (day.rainEarlierMm === null) {
    return { cause: "wetGroundDay", value: day.rainBeforeMm };
  }
  return { cause: "wetGround", value: Math.round((day.rainBeforeMm + day.rainEarlierMm / 2) * 10) / 10 };
}

/**
 * The conditions on the ground: the worst snow over the tour's points decides (the thinnest
 * where the tour needs snow, on a wind-blown summit as in the valley; the deepest where it's a
 * hazard), and so do the highest avalanche danger and the most rain before the tour (wet
 * ground). The cold spell is rated where the climbing is: at the tour's waterfalls and crags. Null when
 * nothing can be rated: where the tour needs snow, when no point has a snow depth. `lowestM` is the
 * elevation of the tour's lowest waypoint, null when it isn't known.
 */
export function rateConditions(
  points: readonly ConditionsPoint[],
  limits: {
    snow: SnowLimits | null;
    avalanche: AvalancheLimits | null;
    wetGround: WetGroundLimits | null;
    coldSpell: ColdSpellLimits | null;
  },
  lowestM: number | null,
): RatedConditions | null {
  const snowLimits = limits.snow;
  const known = points.filter((point) => point.day.snowDepthCm !== null);
  if (snowLimits?.kind === "need" && known.length === 0) {
    return null;
  }
  const snow: RatingReason<ConditionsCause>[] = snowLimits
    ? known.map(({ kind, name, elevationM, day }) => {
        const depth = day.snowDepthCm ?? 0;
        return {
          cause: "snow",
          rating: snowRating(depth, snowLimits, isCarry({ kind, elevationM }, lowestM)),
          value: depth,
          point: { kind, name, elevationM },
          half: null,
        };
      })
    : [];
  const avalancheLimits = limits.avalanche;
  const avalanche: RatingReason<ConditionsCause>[] = avalancheLimits
    ? points.flatMap(({ kind, name, elevationM, danger }) =>
        danger
          ? [
              {
                cause: "avalanche",
                rating: byLimits(danger.level, avalancheLimits.fairFrom, avalancheLimits.poorFrom),
                value: danger.level,
                point: { kind, name, elevationM },
                half: null,
              },
            ]
          : [],
      )
    : [];
  const wetLimits = limits.wetGround;
  const wetGround: RatingReason<ConditionsCause>[] = wetLimits
    ? points.flatMap(({ kind, name, elevationM, day }) => {
        const wet = wetness(day);
        return wet === null
          ? []
          : [
              {
                cause: wet.cause,
                rating: byLimits(wet.value, wetLimits.fairFromMm, wetLimits.poorFromMm),
                value: wet.value,
                point: { kind, name, elevationM },
                half: null,
              },
            ];
      })
    : [];
  const coldLimits = limits.coldSpell;
  const climbPoints = points.filter(isClimbPoint);
  const coldSpell: RatingReason<ConditionsCause>[] = coldLimits
    ? climbPoints.flatMap(({ kind, name, elevationM, day }) => {
        const ice = day.iceDays;
        // Too short a count isn't known to be short while the days before it aren't counted.
        if (ice === null || (!ice.complete && ice.count < coldLimits.goodFromDays)) {
          return [];
        }
        let rating: Rating = "poor";
        if (ice.count >= coldLimits.goodFromDays) {
          rating = "good";
        } else if (ice.count >= coldLimits.fairFromDays) {
          rating = "fair";
        }
        return [{ cause: "iceDays", rating, value: ice.count, point: { kind, name, elevationM }, half: null }];
      })
    : [];
  const all = [...avalanche, ...wetGround, ...snow, ...coldSpell];
  if (all.length === 0) {
    return null;
  }
  const unrated: UnratedCause[] = [];
  if (wetLimits && wetGround.length === 0) {
    unrated.push("wetGround");
  } else if (wetGround.some((wet) => wet.cause === "wetGroundDay")) {
    unrated.push("wetGroundEarlier");
  }
  if (coldLimits && climbPoints.length === 0) {
    unrated.push("coldSpellNoClimbPoint");
  } else if (coldLimits && coldSpell.length === 0) {
    unrated.push("coldSpell");
  }
  const result = rated(all);
  // The highest danger first, then the fewest ice days, then the most rain, then the worst
  // snow: the thinnest or, as a hazard, the deepest.
  const snowOrder = snowLimits?.kind === "hazard" ? -1 : 1;
  const order = (reason: RatingReason<ConditionsCause>) => {
    if (reason.cause === "snow") {
      return snowOrder * (reason.value ?? 0);
    }
    if (reason.cause === "avalanche") {
      return -100_000 - (reason.value ?? 0);
    }
    if (reason.cause === "iceDays") {
      return -75_000 + (reason.value ?? 0);
    }
    return -50_000 - (reason.value ?? 0);
  };
  return { ...result, reasons: result.reasons.sort((a, b) => order(a) - order(b)), unrated };
}
