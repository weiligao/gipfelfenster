import { describe, expect, it } from "vitest";
import { skiTourMinutes, snowshoeTourMinutes, withBuffer } from "./duration";

describe("skiTourMinutes", () => {
  it("climbs 375 m/h and adds a quarter of the ascent for the descent", () => {
    // 1,500 m: 4 h up + 1 h down.
    expect(skiTourMinutes(1500)).toBe(300);
  });

  it("rounds to whole minutes", () => {
    // 900 m: 2.4 h up × 1.25 = 3 h exactly; 1,000 m: 2.667 h × 1.25 = 200 min.
    expect(skiTourMinutes(900)).toBe(180);
    expect(skiTourMinutes(1000)).toBe(200);
  });

  it("is zero without elevation gain", () => {
    expect(skiTourMinutes(0)).toBe(0);
  });
});

describe("snowshoeTourMinutes", () => {
  it("adds half the horizontal time when the vertical time is larger, plus 20 %", () => {
    // 600 m up, 600 m down: 2 h + 1.2 h = 3.2 h vertical; 8 km = 2 h horizontal.
    // 3.2 h + 1 h = 4.2 h, × 1.2 = 5.04 h = 302.4 min.
    expect(snowshoeTourMinutes(600, 600, 8)).toBe(302);
  });

  it("adds half the vertical time when the horizontal time is larger, plus 20 %", () => {
    // 150 m up and down: 0.5 h + 0.3 h = 0.8 h vertical; 12 km = 3 h horizontal.
    // 3 h + 0.4 h = 3.4 h, × 1.2 = 4.08 h = 244.8 min.
    expect(snowshoeTourMinutes(150, 150, 12)).toBe(245);
  });

  it("uses the elevation alone when the distance is unknown", () => {
    // 300 m up and down: 1 h + 0.6 h = 1.6 h, × 1.2 = 115.2 min.
    expect(snowshoeTourMinutes(300, 300, null)).toBe(115);
  });
});

describe("withBuffer", () => {
  it("adds the buffer the user chose", () => {
    expect(withBuffer(300, 30)).toBe(390);
    expect(withBuffer(137, 30)).toBe(178);
    expect(withBuffer(200, 15)).toBe(230);
  });

  it("leaves the duration as is without a buffer", () => {
    expect(withBuffer(137, 0)).toBe(137);
  });
});
