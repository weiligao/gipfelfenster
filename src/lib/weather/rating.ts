import { rated, type Rated, type Rating, type RatingReason } from "../ratings";
import type { Limit, WeatherLimits } from "../activities";
import type { WeatherPointDay } from "./day";

export type WeatherCause = "thunderstorm" | "precipitation" | "steadyPrecipitation" | "gust" | "cold" | "fog";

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

/**
 * The weather during the tour: the worst over its points and both halves of the window.
 * Thunderstorm is poor, fog fair where it counts; any precipitation is fair, the wettest hour
 * and the average per hour decide when it is poor; gusts and wind chill by the limits, where
 * the activity has them.
 * Cloud alone doesn't count: a gray but dry day is fine.
 */
export function rateWeather(points: readonly WeatherPointDay[], limits: WeatherLimits): Rated<WeatherCause> {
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
      add("thunderstorm", values.code >= 95 ? "poor" : null, null);
      add("precipitation", above(values.rainMmH, limits.rainMmH), values.rainMmH);
      const steady =
        limits.rainMeanPoorMmH !== null && values.rainMeanMmH !== null && values.rainMeanMmH > limits.rainMeanPoorMmH;
      add("steadyPrecipitation", steady ? "poor" : null, values.rainMeanMmH);
      add("gust", above(values.gustKmh, limits.gustKmh), values.gustKmh);
      add("cold", below(values.windChillC, limits.windChillC), values.windChillC);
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
