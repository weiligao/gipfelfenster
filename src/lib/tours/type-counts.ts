import { gradesOf } from "../tour-search";
import type { Tour } from "./loaded";
import type { TourActivity } from "./tour";

/** How many tours a type has, in all and per main grade. */
export interface TypeCounts {
  total: number;
  /** Easiest first, only grades with tours; `place` is the grade's on the activity's scale, from 1. */
  grades: { place: number; label: string; count: number }[];
  /** Tours without a grade. */
  ungraded: number;
}

export function typeCounts(activity: TourActivity, tours: readonly Pick<Tour, "grade">[]): TypeCounts {
  const grades = gradesOf(activity).map(({ label, ranks }, index) => ({
    place: index + 1,
    label,
    count: tours.filter(({ grade }) => grade && ranks.includes(grade.rank)).length,
  }));
  return {
    total: tours.length,
    grades: grades.filter(({ count }) => count > 0),
    ungraded: tours.filter(({ grade }) => !grade).length,
  };
}
