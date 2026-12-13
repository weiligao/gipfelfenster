import { describe, expect, it } from "vitest";
import { webMercatorToLonLat } from "./geo";

describe("webMercatorToLonLat", () => {
  it("maps the origin to 0°, 0°", () => {
    expect(webMercatorToLonLat([0, 0])).toEqual({ lon: 0, lat: 0 });
  });

  it("converts a Swiss point (Bern) to WGS84 within about a metre", () => {
    // Bern, Zytglogge: 7.44770° E, 46.94800° N.
    const { lon, lat } = webMercatorToLonLat([829_074.2, 5_933_590.5]);
    expect(lon).toBeCloseTo(7.4477, 4);
    expect(lat).toBeCloseTo(46.948, 4);
  });
});
