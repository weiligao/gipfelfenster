import { describe, expect, it } from "vitest";
import { routeColors } from "./colors";

/** WCAG's contrast with white. */
function contrastWithWhite(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05);
}

describe("routeColors", () => {
  const seven = [70, 10, 30, 20, 60, 50, 40];

  it("gives each route its own color, readable on white", () => {
    const colors = [...routeColors(seven).values()];
    expect(new Set(colors).size).toBe(7);
    for (const color of colors) {
      expect(contrastWithWhite(color)).toBeGreaterThan(4.5);
    }
  });

  it("keeps them when another route is chosen, which comes first then", () => {
    const [first, ...others] = seven;
    const before = routeColors(seven);
    const after = routeColors([...others, first ?? 0]);
    expect(seven.map((id) => after.get(id))).toEqual(seven.map((id) => before.get(id)));
  });
});
