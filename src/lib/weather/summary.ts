import type { WeatherPointDay } from "./day";
import { severity } from "./day";

export type Sky = "clear" | "partly" | "overcast" | "fog" | "rain" | "snow" | "thunderstorm";

/** The icon for a WMO weather code. */
export function sky(code: number): Sky {
  const level = severity(code);
  if (level === 5) {
    return "thunderstorm";
  }
  if (level === 4) {
    // Snowfall and snow showers.
    return (code >= 71 && code <= 77) || code === 85 || code === 86 ? "snow" : "rain";
  }
  return (["clear", "partly", "overcast", "fog"] as const)[level] ?? "partly";
}

type At = WeatherPointDay;

/** One half of the window over all the tour's points: the worst of each value, and where. */
export interface HalfSummary {
  sky: Sky;
  precipitation: { value: number; at: At };
  gust: { value: number; at: At };
  chill: { value: number; at: At };
}

export function halfSummary(points: readonly WeatherPointDay[], half: 0 | 1): HalfSummary | null {
  const [first, ...rest] = points;
  if (!first) {
    return null;
  }
  const worst = (pick: (point: At) => number, worse: (a: number, b: number) => boolean) =>
    rest.reduce((best, point) => (worse(pick(point), best.value) ? { value: pick(point), at: point } : best), {
      value: pick(first),
      at: first,
    });
  const code = worst(
    (point) => severity(point.day.halves[half].code),
    (a, b) => a > b,
  ).at.day.halves[half].code;
  return {
    sky: sky(code),
    precipitation: worst(
      (point) => point.day.halves[half].precipitationMm,
      (a, b) => a > b,
    ),
    gust: worst(
      (point) => point.day.halves[half].gustKmh,
      (a, b) => a > b,
    ),
    chill: worst(
      (point) => point.day.halves[half].windChillC,
      (a, b) => a < b,
    ),
  };
}

/** The most fresh snow at any point over the 48 hours before the window; null if unknown. */
export function freshSnow(points: readonly WeatherPointDay[]): number | null {
  const known = points.map((point) => point.day.freshSnowCm).filter((value) => value !== null);
  return known.length > 0 ? Math.max(...known) : null;
}
