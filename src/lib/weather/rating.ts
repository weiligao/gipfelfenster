import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { Limit, WeatherLimits } from "../activities";
import type { PointDay } from "./day";

export type WeatherCause = "thunderstorm" | "thunderstormRisk" | "precipitation" | "gust" | "cold" | "heat" | "fog";

const above = (value: number, limit: Limit | null): Rating | null => {
  if (!limit) {
    return null;
  }
  if (value > limit.poor) {
    return "poor";
  }
  return value > limit.fair ? "fair" : null;
};
const below = (value: number, limit: Limit | null): Rating | null => {
  if (!limit) {
    return null;
  }
  if (value <= limit.poor) {
    return "poor";
  }
  return value <= limit.fair ? "fair" : null;
};

/** Where the weather is rated: a waypoint, or a place along the route between them. */
export type RatedPoint = RatingReason<WeatherCause>["point"] & { day: PointDay };

/**
 * The weather during the tour: the worst over its points and both halves of the window.
 * A likely thunderstorm is poor and a possible one (any lightning potential) fair or poor by the
 * activity's limit, where they count; fog is fair where it counts; any precipitation is fair, the wettest hour
 * decides when it is poor; gusts, wind chill and heat (the warmest hour) by the limits, where
 * the activity has them.
 * Cloud alone doesn't count: a gray but dry day is fine.
 */
export function rateWeather(points: readonly RatedPoint[], limits: WeatherLimits): Rated<WeatherCause> {
  const reasons: RatingReason<WeatherCause>[] = [];
  for (const { kind, name, elevationM, day } of points) {
    const point = { kind, name, elevationM };
    day.halves.forEach((values, index) => {
      const half = index === 0 ? 0 : 1;
      const add = (cause: WeatherCause, rating: Rating | null, value: number | null) => {
        if (rating) {
          reasons.push({ cause, rating, value, point, half });
        }
      };
      if (limits.thunderstorm) {
        // Likely by the weather code (from THUNDERSTORM_LPI in some hour), possible by any potential.
        const lpi = values.maxLpi;
        if (values.code >= 95) {
          add("thunderstorm", "poor", lpi);
        } else if (lpi !== null && lpi > 0) {
          add("thunderstormRisk", limits.thunderstorm, lpi);
        }
      }
      add("precipitation", above(values.rainMmH, limits.rainMmH), values.rainMmH);
      add("gust", above(values.gustKmh, limits.gustKmh), values.gustKmh);
      add("cold", below(values.windChillC, limits.windChillC), values.windChillC);
      if (values.maxTempC !== null) {
        add("heat", above(values.maxTempC, limits.heatC), values.maxTempC);
      }
      add("fog", limits.fog && (values.code === 45 || values.code === 48) ? "fair" : null, null);
    });
  }
  return sortReasons(rated(reasons));
}

/** One reason per cause, at the point and half where it is worst; the worst value first. */
function sortReasons(result: Rated<WeatherCause>): Rated<WeatherCause> {
  const seen = new Map<string, RatingReason<WeatherCause>>();
  for (const reason of result.reasons) {
    const key = reason.cause;
    const known = seen.get(key);
    if (!known || severityOf(reason) > severityOf(known)) {
      seen.set(key, reason);
    }
  }
  return { ...result, reasons: [...seen.values()].sort((a, b) => severityOf(b) - severityOf(a)) };
}

/** Larger is worse; wind chill counts down. */
const severityOf = (reason: RatingReason<WeatherCause>) =>
  reason.cause === "cold" ? -(reason.value ?? 0) : (reason.value ?? 0);
