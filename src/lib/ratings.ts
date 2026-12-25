import type { PointKind } from "./tours/waypoint-kinds";

/** A rating of the weather or the conditions for a tour on one day. */
export type Rating = "good" | "fair" | "poor";

/** Best first, so the index is how bad a rating is. */
const RATINGS: readonly Rating[] = ["good", "fair", "poor"];

export const ratingRank = (rating: Rating) => RATINGS.indexOf(rating);

/** What a rating rests on: the cause, its value and where it was measured. */
export interface RatingReason<Cause extends string> {
  cause: Cause;
  rating: Rating;
  /** The value behind the cause (mm, km/h, °C, cm); null for a cause without one (thunderstorm, fog). */
  value: number | null;
  point: {
    /** "access-point": a start or end only its source names, of no known kind. "route-point": along the route between the waypoints, named by its distance from the start in km. */
    kind: "access-point" | PointKind | "route-point";
    name: string;
    elevationM: number | null;
  };
  /** The half of the window (0 morning, 1 afternoon); null for values of the whole day. */
  half: 0 | 1 | null;
}

export interface Rated<Cause extends string> {
  rating: Rating;
  /** The causes at the rating's level, worst value first; empty when good. */
  reasons: RatingReason<Cause>[];
  /**
   * Every value that is fair or poor by its limit, at every point and half, worst first: the
   * values the waypoint table marks, below the rating's level too.
   */
  flagged: RatingReason<Cause>[];
}

/** The worst level among `reasons`, with the reasons at that level, and every reason not good. */
export function rated<Cause extends string>(reasons: RatingReason<Cause>[]): Rated<Cause> {
  const rating = RATINGS[Math.max(0, ...reasons.map((reason) => ratingRank(reason.rating)))] ?? "good";
  const flagged = reasons
    .filter((reason) => reason.rating !== "good")
    .sort((a, b) => ratingRank(b.rating) - ratingRank(a.rating));
  return {
    rating,
    reasons: rating === "good" ? [] : reasons.filter((reason) => reason.rating === rating),
    flagged,
  };
}
