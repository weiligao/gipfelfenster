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

/** The most fresh snow at any point over the 48 hours before the window; null if unknown. */
export function freshSnow(points: readonly WeatherPointDay[]): number | null {
  const known = points.map((point) => point.day.freshSnowCm).filter((value) => value !== null);
  return known.length > 0 ? Math.max(...known) : null;
}
