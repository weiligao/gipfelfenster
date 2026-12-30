import { describe, expect, it } from "vitest";
import { routeMarks, stageMarks } from "./colors";

type Rgb = [number, number, number];

/** Linear RGB. */
const linear = (hex: string) =>
  [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as Rgb;

const times = (matrix: Rgb[], [r, g, b]: Rgb) => matrix.map(([x, y, z]) => x * r + y * g + z * b) as Rgb;

/** WCAG's contrast with white. */
function contrastWithWhite(hex: string): number {
  const [red, green, blue] = linear(hex);
  return 1.05 / (0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05);
}

/** What people with a color blindness see (Machado et al., 2009, full severity). */
const BLINDNESS: Record<string, Rgb[]> = {
  red: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  green: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  blue: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/** The distance of two colors in OKLab, times 100. */
function difference(a: string, b: string, blindness?: Rgb[]): number {
  const lab = (hex: string) => {
    const seen = blindness ? times(blindness, linear(hex)).map((v) => Math.min(1, Math.max(0, v))) : linear(hex);
    const lms = times(
      [
        [0.4122214708, 0.5363325363, 0.0514459929],
        [0.2119034982, 0.6806995451, 0.1073969566],
        [0.0883024619, 0.2817188376, 0.6299787005],
      ],
      seen as Rgb,
    ).map(Math.cbrt) as Rgb;
    return times(
      [
        [0.2104542553, 0.793617785, -0.0040720468],
        [1.9779984951, -2.428592205, 0.4505937099],
        [0.0259040371, 0.7827717662, -0.808675766],
      ],
      lms,
    );
  };
  const [from, to] = [lab(a), lab(b)];
  return 100 * Math.hypot(from[0] - to[0], from[1] - to[1], from[2] - to[2]);
}

describe("routeMarks", () => {
  const seven = [70, 10, 30, 20, 60, 50, 40];
  const marksOf = (id: number) => routeMarks(id, seven);
  const colors = [...marksOf(10).values()].map(({ color }) => color);
  const pairs = colors.flatMap((a, i) => colors.slice(i + 1).map((b) => [a, b] as const));

  it("numbers the routes and gives each a color readable on white", () => {
    expect([...marksOf(10).values()].map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const color of colors) {
      expect(contrastWithWhite(color)).toBeGreaterThan(4.5);
    }
  });

  it("has colors that differ, also for the color-blind", () => {
    expect(pairs).toHaveLength(21);
    for (const [a, b] of pairs) {
      expect(difference(a, b), `${a} ${b}`).toBeGreaterThan(15);
      for (const [name, matrix] of Object.entries(BLINDNESS)) {
        expect(difference(a, b, matrix), `${a} ${b}, ${name}`).toBeGreaterThan(8);
      }
    }
  });

  it("keeps them when another route is chosen", () => {
    for (const id of seven) {
      expect(marksOf(id)).toEqual(marksOf(10));
    }
  });
});

describe("stageMarks", () => {
  const ids = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i);
  const colorsOf = (marks: ReadonlyMap<number, { color: string }>) => [...marks.values()].map(({ color }) => color);

  it("gives each its own color while there are enough, after the variants'", () => {
    const { previous, next } = stageMarks(
      1,
      [1, 2],
      { previous: [11, 12], next: [21, 22, 23] },
      { previous: 0, next: 0 },
    );
    const all = [routeMarks(1, [1, 2]), previous, next].flatMap(colorsOf);
    expect(new Set(all).size).toBe(7);
    expect(previous.get(11)).toMatchObject({ number: 1, kind: "previous" });
    expect(next.get(23)).toMatchObject({ number: 3, kind: "next" });
  });

  it("splits many into even parts, whose colors differ within each kind", () => {
    const stages = { previous: ids(100, 15), next: ids(200, 8) };
    const first = stageMarks(1, [1], stages, { previous: 0, next: 0 });
    const second = stageMarks(1, [1], stages, { previous: 1, next: 0 });
    expect([...second.previous].map(([id, { number }]) => [id, number])).toEqual(
      ids(5, 5).map((i) => [100 + i, i + 1]),
    );
    expect(new Set(colorsOf(second.previous)).size).toBe(5);
    expect(second.next).toEqual(first.next);
    expect(first.next.size).toBe(4);
  });
});
