import { describe, expect, it } from "vitest";
import winter from "../sources/slf/fixtures/bulletin-2026-12-15.json";
import { parseBulletin } from "../sources/slf/caaml";
import { dangerAreas, roundShapes } from "./map";

describe("dangerAreas", () => {
  const { shapes, regions } = parseBulletin(winter);

  it("has every warning region with its level, and those SLF doesn't rate without one", () => {
    const areas = dangerAreas(shapes, regions);
    expect(areas).toHaveLength(shapes.length);
    const at = (id: string) => areas[shapes.findIndex((shape) => shape.id === id)];
    expect(at("2224")).toMatchObject({ level: 3, subdivision: regions["2224"]?.subdivision });
    expect(at("9111")).toMatchObject({ level: null, subdivision: null });
  });

  it("rounds the outlines to 4 decimals and keeps them closed", () => {
    for (const { rings } of roundShapes(shapes)) {
      for (const ring of rings) {
        expect(ring.at(-1)).toEqual(ring[0]);
        expect(ring.flat().every((degrees) => degrees === Number(degrees.toFixed(4)))).toBe(true);
      }
    }
  });
});
