import { describe, expect, it } from "vitest";
import { shownWith } from "./variant-group";

const group = (count: number) => Array.from({ length: count }, (_, i) => 100 + i);

describe("shownWith", () => {
  it("shows a small group whole, whichever is chosen", () => {
    const all = group(7).map((id, i) => ({ id, number: i + 1 }));
    for (const id of group(7)) {
      expect(shownWith(id, group(7))).toEqual(all);
    }
  });

  it("splits a larger one into even parts, which stay the same within a part, with their numbers", () => {
    for (const count of [8, 9, 15, 39]) {
      const ids = group(count);
      const sizes = ids.map((id) => {
        const shown = shownWith(id, ids);
        expect(shown.map((route) => route.id)).toContain(id);
        for (const other of shown) {
          expect(other.number).toBe(ids.indexOf(other.id) + 1);
          expect(shownWith(other.id, ids)).toEqual(shown);
        }
        return shown.length;
      });
      expect(Math.max(...sizes)).toBeLessThanOrEqual(7);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it("shows a tour without variants alone", () => {
    expect(shownWith(5, [5])).toEqual([{ id: 5, number: 1 }]);
  });
});
