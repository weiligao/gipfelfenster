import { describe, expect, it } from "vitest";
import type { AvalancheProblem, RegionBulletin } from "./bulletin";
import { dangerAt } from "./danger";
import { regionAt, type RegionShape } from "./regions";

const problem = (overrides: Partial<AvalancheProblem>): AvalancheProblem => ({
  type: "wind_slab",
  level: 3,
  period: "all_day",
  lowerM: null,
  upperM: null,
  aspects: [],
  text: null,
  ...overrides,
});

/** Considerable (3-) on north-facing slopes above 2,200 m, moderate wet snow below 2,400 m in the afternoon. */
const bulletin: RegionBulletin = {
  name: "Südliche Urseren",
  level: 3,
  subdivision: "minus",
  problems: [
    problem({ type: "persistent_weak_layers", level: 3, lowerM: 2200, aspects: ["NW", "N", "NE"] }),
    problem({ type: "wet_snow", level: 2, period: "later", upperM: 2400 }),
  ],
};

const at = (m: number, aspects: string[] = ["N"]) => [{ fromM: m, toM: m, aspects }];

describe("dangerAt", () => {
  it("gives the level of the problem whose zone the terrain lies in", () => {
    expect(dangerAt("2224", bulletin, at(2600))).toEqual({
      regionId: "2224",
      level: 3,
      subdivision: "minus",
      inZone: true,
      ratedLevel: 3,
    });
  });

  it("takes the problem's own level when only a lower one applies, without the subdivision", () => {
    expect(dangerAt("2224", bulletin, at(1800))).toMatchObject({ level: 2, subdivision: null, inZone: true });
  });

  it("outside every zone keeps the region's level and rates one lower", () => {
    const sunny = dangerAt("2224", bulletin, at(2600, ["S"]));
    expect(sunny).toMatchObject({ level: 3, inZone: false, ratedLevel: 2 });
  });

  it("counts unknown aspects as every aspect", () => {
    expect(dangerAt("2224", bulletin, at(2600, []))).toMatchObject({ level: 3, inZone: true });
  });

  it("counts a bound exactly at the elevation as in the zone", () => {
    expect(dangerAt("2224", bulletin, at(2200))).toMatchObject({ level: 3, inZone: true });
  });

  it("is in the zone everywhere when the bulletin names no problem", () => {
    const plain = { ...bulletin, level: 2 as const, subdivision: null, problems: [] };
    expect(dangerAt("1111", plain, at(1500, ["S"]))).toMatchObject({ level: 2, inZone: true, ratedLevel: 2 });
  });

  it("never rates below level 1", () => {
    const low = { ...bulletin, level: 1 as const, problems: [problem({ level: 1, lowerM: 3000 })] };
    expect(dangerAt("1111", low, at(1500))).toMatchObject({ level: 1, inZone: false, ratedLevel: 1 });
  });
});

describe("regionAt", () => {
  const square: RegionShape = {
    id: "1",
    rings: [
      [
        [8, 46],
        [8.1, 46],
        [8.1, 46.1],
        [8, 46.1],
        [8, 46],
      ],
    ],
  };

  it("takes the region a point lies in", () => {
    expect(regionAt({ lon: 8.05, lat: 46.05 }, [square])).toBe("1");
  });

  it("takes the nearest region within 1 km of a point in a gap between outlines", () => {
    // About 500 m east of the square.
    expect(regionAt({ lon: 8.1065, lat: 46.05 }, [square])).toBe("1");
    // About 2 km east.
    expect(regionAt({ lon: 8.126, lat: 46.05 }, [square])).toBeNull();
  });

  it("leaves out a hole in a region, and takes the nearer of two regions", () => {
    const hole: [number, number][] = [
      [8.04, 46.04],
      [8.06, 46.04],
      [8.06, 46.06],
      [8.04, 46.06],
      [8.04, 46.04],
    ];
    const ring = square.rings[0] ?? [];
    const enclave: RegionShape = { id: "2", rings: [hole] };
    expect(regionAt({ lon: 8.05, lat: 46.05 }, [{ id: "1", rings: [ring, hole] }, enclave])).toBe("2");
    const east: RegionShape = { id: "3", rings: [ring.map(([lon, lat]) => [lon + 0.11, lat] as [number, number])] };
    // In the 0.01° gap between the two, closer to the eastern one.
    expect(regionAt({ lon: 8.107, lat: 46.05 }, [square, east])).toBe("3");
  });
});
