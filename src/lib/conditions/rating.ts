import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { AvalancheLimits, SnowLimits, WetRockLimits } from "../activities";
import type { PointDanger } from "../avalanche/danger";
import type { WeatherPointDay } from "../weather/day";

/**
 * snow: the snow depth. avalanche: the danger level in the bulletin's core zone;
 * avalancheOutside: the region's level where the tour lies outside that zone, rated one lower.
 * wetRock: the precipitation of the 24 hours before, mm.
 */
export type ConditionsCause = "snow" | "avalanche" | "avalancheOutside" | "wetRock";

/** A point of the tour with its forecast and, where a bulletin covers it, the avalanche danger. */
export type ConditionsPoint = WeatherPointDay & { danger: PointDanger | null };

function byLimits(value: number, fairFrom: number, poorFrom: number): Rating {
  if (value >= poorFrom) {
    return "poor";
  }
  return value >= fairFrom ? "fair" : "good";
}

/** The rating of a snow depth: thin snow is bad where the tour needs it, deep snow where it's a hazard. */
function snowRating(depth: number, limits: SnowLimits): Rating {
  if (limits.kind === "hazard") {
    return byLimits(depth, limits.fairFromCm, limits.poorFromCm);
  }
  if (depth >= limits.goodFromCm) {
    return "good";
  }
  return depth >= limits.fairFromCm ? "fair" : "poor";
}

/**
 * The conditions on the ground: the worst snow over the tour's points decides (the thinnest
 * where the tour needs snow, whether at the start or on a wind-blown summit; the deepest where
 * it's a hazard), and so do the highest avalanche danger and the most rain before the tour
 * (wet rock). Null when nothing can be rated:
 * where the tour needs snow, when no point has a snow depth.
 */
export function rateConditions(
  points: readonly ConditionsPoint[],
  limits: { snow: SnowLimits | null; avalanche: AvalancheLimits | null; wetRock: WetRockLimits | null },
): Rated<ConditionsCause> | null {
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
          rating: snowRating(depth, snowLimits),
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
  const wetLimits = limits.wetRock;
  const wetRock: RatingReason<ConditionsCause>[] = wetLimits
    ? points.flatMap(({ kind, name, elevationM, day }) =>
        day.rainBeforeMm === null
          ? []
          : [
              {
                cause: "wetRock",
                rating: byLimits(day.rainBeforeMm, wetLimits.fairFromMm, wetLimits.poorFromMm),
                value: day.rainBeforeMm,
                point: { kind, name, elevationM },
                half: null,
              },
            ],
      )
    : [];
  if (avalanche.length === 0 && snow.length === 0 && wetRock.length === 0) {
    return null;
  }
  const result = rated([...avalanche, ...wetRock, ...snow]);
  // The highest danger first, then the most rain, then the worst snow: the thinnest or, as a
  // hazard, the deepest.
  const snowOrder = snowLimits?.kind === "hazard" ? -1 : 1;
  const order = (reason: RatingReason<ConditionsCause>) => {
    if (reason.cause === "snow") {
      return snowOrder * (reason.value ?? 0);
    }
    return (reason.cause === "wetRock" ? -50_000 : -100_000) - (reason.value ?? 0);
  };
  return { ...result, reasons: result.reasons.sort((a, b) => order(a) - order(b)) };
}
