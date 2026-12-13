import { describe, expect, it } from "vitest";
import { DEFAULT_MUNTER_RATES, munterMinutes, withBuffer } from "./duration";

describe("munterMinutes", () => {
  it("adds ascent and descent, each as units over its rate", () => {
    // 6 km and 900 m each way, rates 4 up and 8 down:
    // up (6 + 9) / 4 = 3.75 h, down (6 + 9) / 8 = 1.875 h, total 5.625 h = 337.5 min.
    const legs = { ascentM: 900, descentM: 900, ascentKm: 6, descentKm: 6 };
    expect(munterMinutes(legs, { ascent: 4, descent: 8 })).toBe(338);
  });

  it("uses the elevation alone when the distance is unknown", () => {
    // 1,250 m up and down on skis: 12.5 / 4 = 3.125 h, 12.5 / 8 = 1.5625 h = 281.25 min.
    const legs = { ascentM: 1250, descentM: 1250, ascentKm: 0, descentKm: 0 };
    expect(munterMinutes(legs, DEFAULT_MUNTER_RATES.skitouring)).toBe(281);
  });

  it("is slower on snowshoes than on skis", () => {
    const legs = { ascentM: 900, descentM: 900, ascentKm: 4, descentKm: 4 };
    // Snowshoes: 13 / 3 + 13 / 4 = 7.583 h = 455 min. Skis: 13 / 4 + 13 / 8 = 4.875 h = 292.5 min.
    expect(munterMinutes(legs, DEFAULT_MUNTER_RATES.snowshoeing)).toBe(455);
    expect(munterMinutes(legs, DEFAULT_MUNTER_RATES.skitouring)).toBe(293);
  });

  it("takes the user's own rates", () => {
    // Trail breaking: 3 up instead of 4. 12 / 3 + 12 / 8 = 5.5 h.
    const legs = { ascentM: 1000, descentM: 1000, ascentKm: 2, descentKm: 2 };
    expect(munterMinutes(legs, { ascent: 3, descent: 8 })).toBe(330);
  });
});

describe("withBuffer", () => {
  it("adds the buffer the user chose", () => {
    expect(withBuffer(300, 20)).toBe(360);
    expect(withBuffer(137, 30)).toBe(178);
  });

  it("leaves the duration as is without a buffer", () => {
    expect(withBuffer(137, 0)).toBe(137);
  });
});
