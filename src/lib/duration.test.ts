import { describe, expect, it } from "vitest";
import { ascentShare, munterMinutes, withBuffer } from "./duration";

describe("munterMinutes", () => {
  it("adds ascent and descent, each as units over its rate", () => {
    // 6 km and 900 m each way on skis, rates 4 up and 10 down:
    // up (6 + 9) / 4 = 3.75 h, down (6 + 9) / 10 = 1.5 h, total 5.25 h = 315 min.
    const legs = { ascentM: 900, descentM: 900, ascentKm: 6, descentKm: 6 };
    expect(munterMinutes(legs, "skitouring")).toBe(315);
  });

  it("uses the elevation alone when the distance is unknown", () => {
    // 1,250 m up and down on skis: 12.5 / 4 = 3.125 h, 12.5 / 10 = 1.25 h = 262.5 min.
    const legs = { ascentM: 1250, descentM: 1250, ascentKm: 0, descentKm: 0 };
    expect(munterMinutes(legs, "skitouring")).toBe(263);
  });

  it("is slower on snowshoes than on skis", () => {
    const legs = { ascentM: 900, descentM: 900, ascentKm: 4, descentKm: 4 };
    // Snowshoes: 13 / 3 + 13 / 5 = 6.933 h = 416 min. Skis: 13 / 4 + 13 / 10 = 4.55 h = 273 min.
    expect(munterMinutes(legs, "snowshoeing")).toBe(416);
    expect(munterMinutes(legs, "skitouring")).toBe(273);
  });
});

describe("withBuffer", () => {
  it("adds the buffer the user chose and rounds up to the next half hour", () => {
    expect(withBuffer(300, 20)).toBe(360);
    expect(withBuffer(137, 30)).toBe(180);
    expect(withBuffer(326, 20)).toBe(420);
  });

  it("only rounds up without a buffer", () => {
    expect(withBuffer(137, 0)).toBe(150);
    expect(withBuffer(150, 0)).toBe(150);
  });
});

describe("ascentShare", () => {
  it("is the ascent's part of the moving time", () => {
    // Skis, 1,250 m without distance: up 3.125 h, down 1.25 h, so 3.125 / 4.375.
    const legs = { ascentM: 1250, descentM: 1250, ascentKm: 0, descentKm: 0 };
    expect(ascentShare(legs, "skitouring")).toBeCloseTo(0.714, 3);
  });

  it("is 0 for a tour without ascent, descent or distance", () => {
    expect(ascentShare({ ascentM: 0, descentM: 0, ascentKm: 0, descentKm: 0 }, "snowshoeing")).toBe(0);
  });
});
