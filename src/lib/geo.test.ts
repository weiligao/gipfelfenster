import { describe, expect, it } from "vitest";
import { distanceKm, webMercatorToLonLat } from "./geo";

describe("webMercatorToLonLat", () => {
  it("maps the origin to 0°, 0°", () => {
    expect(webMercatorToLonLat([0, 0])).toEqual({ lon: 0, lat: 0 });
  });

  it("converts a Swiss point (Bern) to WGS84 within about a meter", () => {
    // Bern, Zytglogge: 7.44770° E, 46.94800° N.
    const { lon, lat } = webMercatorToLonLat([829_074.2, 5_933_590.5]);
    expect(lon).toBeCloseTo(7.4477, 4);
    expect(lat).toBeCloseTo(46.948, 4);
  });
});

describe("distanceKm", () => {
  it("measures the straight-line distance between two points", () => {
    // Bern to Zürich HB (8.5402° E, 47.3782° N): about 95.5 km.
    expect(distanceKm({ lon: 7.4477, lat: 46.948 }, { lon: 8.5402, lat: 47.3782 })).toBeCloseTo(95.5, 0);
  });

  it("is zero for the same point", () => {
    expect(distanceKm({ lon: 7.4477, lat: 46.948 }, { lon: 7.4477, lat: 46.948 })).toBe(0);
  });
});
