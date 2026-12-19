import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { AvalancheLimits, SnowLimits, WetGroundLimits } from "../activities";
import type { PointDanger } from "../avalanche/danger";
import type { WeatherPointDay } from "../weather/day";

/**
 * snow: the snow depth. avalanche: the danger level in the bulletin's core zone;
 * avalancheOutside: the region's level where the tour lies outside that zone, rated one lower.
 * wetGround: the rain of the 24 hours before plus half of the 24 before those, mm;
 * wetGroundDay: the rain of the 24 hours before alone, where the earlier 24 aren't known.
 */
export type ConditionsCause = "snow" | "avalanche" | "avalancheOutside" | "wetGround" | "wetGroundDay";

/**
 * What the activity rates but the forecast doesn't tell for the tour: wetGround, no rain before
 * at any point; wetGroundEarlier, only the last 24 hours of it at some point.
 */
type UnratedCause = "wetGround" | "wetGroundEarlier";

export type RatedConditions = Rated<ConditionsCause> & { unrated: UnratedCause[] };

/** A point of the tour with its forecast and, where a bulletin covers it, the avalanche danger. */
export type ConditionsPoint = WeatherPointDay & { danger: PointDanger | null };

function byLimits(value: number, fairFrom: number, poorFrom: number): Rating {
  if (value >= poorFrom) {
    return "poor";
  }
  return value >= fairFrom ? "fair" : "good";
}

/**
 * The rating of a snow depth: thin snow is bad where the tour needs it, deep snow where it's a
 * hazard. Where it's needed, thin snow at an access point is fair at worst: you may carry your
 * skis or snowshoes from a green valley to the snow.
 */
function snowRating(depth: number, limits: SnowLimits, kind: ConditionsPoint["kind"]): Rating {
  if (limits.kind === "hazard") {
    return byLimits(depth, limits.fairFromCm, limits.poorFromCm);
  }
  if (depth >= limits.goodFromCm) {
    return "good";
  }
  return depth >= limits.fairFromCm || kind === "access-point" ? "fair" : "poor";
}

/** The rain the ground is still wet from: the last 24 hours, and half of the 24 before them. */
function wetness(day: ConditionsPoint["day"]): { cause: ConditionsCause; value: number } | null {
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
 * ground). Null when nothing can be rated: where the tour needs snow, when no point has a snow
 * depth.
 */
export function rateConditions(
  points: readonly ConditionsPoint[],
  limits: { snow: SnowLimits | null; avalanche: AvalancheLimits | null; wetGround: WetGroundLimits | null },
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
          rating: snowRating(depth, snowLimits, kind),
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
                cause: danger.inZone ? "avalanche" : "avalancheOutside",
                rating: byLimits(danger.ratedLevel, avalancheLimits.fairFrom, avalancheLimits.poorFrom),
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
  if (avalanche.length === 0 && snow.length === 0 && wetGround.length === 0) {
    return null;
  }
  const unrated: UnratedCause[] = [];
  if (wetLimits && wetGround.length === 0) {
    unrated.push("wetGround");
  } else if (wetGround.some((reason) => reason.cause === "wetGroundDay")) {
    unrated.push("wetGroundEarlier");
  }
  const result = rated([...avalanche, ...wetGround, ...snow]);
  // The highest danger first, then the most rain, then the worst snow: the thinnest or, as a
  // hazard, the deepest.
  const snowOrder = snowLimits?.kind === "hazard" ? -1 : 1;
  const order = (reason: RatingReason<ConditionsCause>) => {
    if (reason.cause === "snow") {
      return snowOrder * (reason.value ?? 0);
    }
    const wet = reason.cause === "wetGround" || reason.cause === "wetGroundDay";
    return (wet ? -50_000 : -100_000) - (reason.value ?? 0);
  };
  return { ...result, reasons: result.reasons.sort((a, b) => order(a) - order(b)), unrated };
}
