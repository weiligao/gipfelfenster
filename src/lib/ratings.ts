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
    kind: "access-point" | "summit" | "pass" | "hut" | "crag" | "waterfall";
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
}

/** The worst level among `reasons`, with the reasons at that level. */
export function rated<Cause extends string>(reasons: RatingReason<Cause>[]): Rated<Cause> {
  const rating = RATINGS[Math.max(0, ...reasons.map((reason) => ratingRank(reason.rating)))] ?? "good";
  return { rating, reasons: rating === "good" ? [] : reasons.filter((reason) => reason.rating === rating) };
}
