import { ratingRank, type Rating } from "@/lib/ratings";
import type { TourMarker } from "@/lib/tours/summary";

/** The rating a tour's marker shows: the worse of its two, the only one it has, or null. */
export function worse({ weather, conditions }: Pick<TourMarker, "weather" | "conditions">): Rating | null {
  if (weather === null || conditions === null) {
    return weather ?? conditions;
  }
  return ratingRank(weather) >= ratingRank(conditions) ? weather : conditions;
}
