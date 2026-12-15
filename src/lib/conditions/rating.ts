import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { AvalancheLimits, SnowLimits } from "../activities";
import type { PointDanger } from "../avalanche/danger";
import type { WeatherPointDay } from "../weather/day";

/**
 * snow: the snow depth. avalanche: the danger level in the bulletin's core zone;
 * avalancheOutside: the region's level where the tour lies outside that zone, rated one lower.
 */
export type ConditionsCause = "snow" | "avalanche" | "avalancheOutside";

/** A point of the tour with its forecast and, where a bulletin covers it, the avalanche danger. */
export type ConditionsPoint = WeatherPointDay & { danger: PointDanger | null };

function byLimits(value: number, fairFrom: number, poorFrom: number): Rating {
  if (value >= poorFrom) {
    return "poor";
  }
  return value >= fairFrom ? "fair" : "good";
}

/**
 * The conditions on the ground: the thinnest snow over the tour's points decides, whether at the
 * start or on a wind-blown summit, and so does the highest avalanche danger. Null when no point
 * has a snow depth.
 */
export function rateConditions(
  points: readonly ConditionsPoint[],
  limits: { snow: SnowLimits; avalanche: AvalancheLimits | null },
): Rated<ConditionsCause> | null {
  const known = points.filter((point) => point.day.snowDepthCm !== null);
  if (known.length === 0) {
    return null;
  }
  const snow: RatingReason<ConditionsCause>[] = known.map(({ kind, name, elevationM, day }) => {
    const depth = day.snowDepthCm ?? 0;
    let rating: Rating = "poor";
    if (depth >= limits.snow.goodFromCm) {
      rating = "good";
    } else if (depth >= limits.snow.fairFromCm) {
      rating = "fair";
    }
    return { cause: "snow", rating, value: depth, point: { kind, name, elevationM }, half: null };
  });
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
  const result = rated([...avalanche, ...snow]);
  // The highest danger first, then the thinnest snow.
  const order = (reason: RatingReason<ConditionsCause>) =>
    reason.cause === "snow" ? (reason.value ?? 0) : -100 + -(reason.value ?? 0);
  return { ...result, reasons: result.reasons.sort((a, b) => order(a) - order(b)) };
}
