import { describe, expect, it } from "vitest";
import { sacSkiGrade } from "../grades";
import { typeCounts } from "./type-counts";

const graded = (original: string) => ({ grade: sacSkiGrade(original) });

describe("typeCounts", () => {
  it("counts by main grade, easiest first, without the grades no tour has", () => {
    const tours = [graded("WS+"), graded("L"), graded("WS"), graded("WS-"), { grade: null }];
    expect(typeCounts("skitouring", tours)).toEqual({
      total: 5,
      grades: [
        { place: 1, label: "L", count: 1 },
        { place: 2, label: "WS", count: 3 },
      ],
      ungraded: 1,
    });
  });

  it("has no grades for a type without a scale", () => {
    expect(typeCounts("winter_hiking", [{ grade: null }])).toEqual({ total: 1, grades: [], ungraded: 1 });
  });
});
