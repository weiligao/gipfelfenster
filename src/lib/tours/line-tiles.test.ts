import { describe, expect, it } from "vitest";
import { isLineTile, lineTilesIn } from "./line-tiles";

describe("lineTilesIn", () => {
  it("has the one tile around a small box", () => {
    // Andermatt: the tile from 8.44° to 8.79° east and from 46.56° to 46.80° north.
    expect(lineTilesIn([8.55, 46.6, 8.65, 46.7])).toEqual([{ x: 536, y: 361 }]);
  });

  it("has every tile a box touches", () => {
    expect(lineTilesIn([8.7, 46.7, 8.9, 46.9])).toEqual([
      { x: 536, y: 360 },
      { x: 536, y: 361 },
      { x: 537, y: 360 },
      { x: 537, y: 361 },
    ]);
  });

  it("leaves out what lies outside Switzerland", () => {
    expect(lineTilesIn([2.3, 48.8, 2.4, 48.9])).toEqual([]);
    const all = lineTilesIn([-180, -80, 180, 80]);
    expect(all).toHaveLength(150);
    expect(all.every(isLineTile)).toBe(true);
  });
});

describe("isLineTile", () => {
  it("knows the grid's edges", () => {
    expect(isLineTile({ x: 528, y: 356 })).toBe(true);
    expect(isLineTile({ x: 542, y: 365 })).toBe(true);
    expect(isLineTile({ x: 527, y: 360 })).toBe(false);
    expect(isLineTile({ x: 543, y: 360 })).toBe(false);
    expect(isLineTile({ x: 536, y: 355 })).toBe(false);
    expect(isLineTile({ x: 536, y: 366 })).toBe(false);
  });
});
