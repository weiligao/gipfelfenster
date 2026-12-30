import { describe, expect, it } from "vitest";
import { NetworkBuilder, type Place } from "./network";

const EAST = 2_600_000;
const NORTH = 1_200_000;
type Point = readonly [x: number, y: number, elevation: number];
const at = (x: number, y: number): Place => [EAST + x, NORTH + y];

/** The network of `ways`, given in meters from a corner. */
function network(starts: Place[], stops: Place[], ways: Point[][], minJunctions = 1) {
  const builder = new NetworkBuilder(starts, stops, minJunctions);
  for (const way of ways) {
    builder.add(Float64Array.from(way.flatMap(([x, y, elevation]) => [EAST + x, NORTH + y, elevation])));
  }
  return builder.build();
}

describe("walks", () => {
  it("follows the paths, not the straight line, and counts climb and descent", () => {
    // Up a ridge and down to the stop behind it.
    const built = network(
      [at(0, 0)],
      [at(0, 900)],
      [
        [
          [0, 0, 500],
          [1000, 0, 600],
        ],
        [
          [1000, 0, 600],
          [1000, 900, 550],
        ],
        [
          [0, 900, 500],
          [1000, 900, 550],
        ],
      ],
    );
    expect(built.walks(0, [0]).get(0)).toMatchObject({ distanceM: 2900, ascentM: 100, descentM: 100 });
  });

  it("joins a path between its ends, with the gap to it", () => {
    const built = network(
      [at(400, 30)],
      [at(1000, 0)],
      [
        [
          [0, 0, 500],
          [400, 0, 540],
          [1000, 0, 520],
        ],
      ],
    );
    expect(built.walks(0, [0]).get(0)).toMatchObject({ distanceM: 630, ascentM: 0, descentM: 20 });
  });

  it("takes the faster way, not the shorter one, and the same both ways", () => {
    const ways: Point[][] = [
      [
        [0, 0, 500],
        [500, 0, 800],
        [1000, 0, 500],
      ],
      [
        [0, 0, 500],
        [500, 600, 500],
        [1000, 0, 500],
      ],
    ];
    const ends = [at(0, 0), at(1000, 0)];
    const built = network(ends, ends, ways);
    const there = built.walks(0, [1]).get(1);
    expect(there?.ascentM).toBe(0);
    expect(there?.distanceM).toBeCloseTo(1562, 0);
    expect(built.walks(1, [0]).get(0)?.minutes).toBeCloseTo(there?.minutes ?? 0);
  });

  it("doesn't step off a bridge onto the road below", () => {
    const built = network(
      [at(0, 0)],
      [at(1000, 1000)],
      [
        [
          [0, 0, 540],
          [1000, 0, 540],
        ],
        [
          [1000, 0, 500],
          [1000, 1000, 500],
        ],
      ],
    );
    expect(built.walks(0, [0]).size).toBe(0);
  });

  it("finds every stop, however many share a path, and none without a path near it", () => {
    const stops = [at(100, 0), at(100, 5), at(2000, 0), at(1000, 900)];
    const built = network([at(0, 0)], stops, [
      [
        [0, 0, 500],
        [100, 0, 500],
        [2000, 0, 500],
      ],
    ]);
    const walks = built.walks(0, [0, 1, 2, 3]);
    expect([...walks.keys()].sort()).toEqual([0, 1, 2]);
    expect(walks.get(1)?.distanceM).toBe(105);
  });

  it("doesn't join a small piece of path that leads nowhere", () => {
    const ways: Point[][] = [
      [
        [0, 10, 500],
        [50, 10, 500],
      ],
      [
        [0, 100, 500],
        [500, 100, 500],
      ],
      [
        [500, 100, 500],
        [1000, 100, 500],
      ],
    ];
    const built = network([at(0, 0)], [at(1000, 100)], ways, 3);
    expect(built.walks(0, [0]).get(0)?.distanceM).toBe(1100);
  });

  it("gives up after four hours", () => {
    const built = network(
      [at(0, 0)],
      [at(2900, 0)],
      [
        [
          [0, 0, 500],
          [2900, 0, 500 + 2000],
        ],
      ],
    );
    expect(built.walks(0, [0]).size).toBe(0);
  });

  it("finds the shortest of many ways", () => {
    // Streets in a square of 9 by 9 crossings, each with a detour of its own.
    const SIDE = 9;
    const spot = (n: number) => [(n % SIDE) * 100, Math.floor(n / SIDE) * 100] as const;
    const streets: [from: number, to: number, meters: number][] = [];
    const ways: Point[][] = [];
    for (let n = 0; n < SIDE * SIDE; n++) {
      const [x, y] = spot(n);
      for (const [to, isEast] of [
        [n + 1, true],
        [n + SIDE, false],
      ] as const) {
        if (isEast ? x < (SIDE - 1) * 100 : to < SIDE * SIDE) {
          const aside = (n * 37 + to * 53) % 90;
          const [toX, toY] = spot(to);
          const middle: Point = isEast ? [x + 50, y + aside, 500] : [x + aside, y + 50, 500];
          ways.push([[x, y, 500], middle, [toX, toY, 500]]);
          streets.push([n, to, 2 * Math.hypot(50, aside)]);
        }
      }
    }
    const shortest = Array.from({ length: SIDE * SIDE }, (_, n) => (n === 0 ? 0 : Infinity));
    for (let round = 0; round < SIDE * SIDE; round++) {
      for (const [from, to, meters] of streets) {
        shortest[to] = Math.min(shortest[to] ?? Infinity, (shortest[from] ?? Infinity) + meters);
        shortest[from] = Math.min(shortest[from] ?? Infinity, (shortest[to] ?? Infinity) + meters);
      }
    }
    const crossings = shortest.map((_, n) => at(...spot(n)));
    const walks = network([at(0, 0)], crossings, ways).walks(0, [...crossings.keys()]);
    for (const [n, meters] of shortest.entries()) {
      expect(walks.get(n)?.distanceM).toBeCloseTo(meters, 1);
    }
  });
});
