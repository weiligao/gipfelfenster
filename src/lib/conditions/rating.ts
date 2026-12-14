import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { SnowLimits } from "../activities";
import type { WeatherPointDay } from "../weather/day";

/** For now the snow depth; the avalanche danger joins it later as a second cause. */
export type ConditionsCause = "snow";

/**
 * The conditions on the ground: the thinnest snow over the tour's points decides, whether
 * at the start or on a wind-blown summit. Null when no point has a snow depth.
 */
export function rateConditions(points: readonly WeatherPointDay[], limits: SnowLimits): Rated<ConditionsCause> | null {
  const known = points.filter((point) => point.day.snowDepthCm !== null);
  if (known.length === 0) {
    return null;
  }
  const reasons: RatingReason<ConditionsCause>[] = known.map(({ kind, name, elevationM, day }) => {
    const depth = day.snowDepthCm ?? 0;
    let rating: Rating = "poor";
    if (depth >= limits.goodFromCm) {
      rating = "good";
    } else if (depth >= limits.fairFromCm) {
      rating = "fair";
    }
    return { cause: "snow", rating, value: depth, point: { kind, name, elevationM }, half: null };
  });
  const result = rated(reasons);
  return { ...result, reasons: result.reasons.sort((a, b) => (a.value ?? 0) - (b.value ?? 0)) };
}
