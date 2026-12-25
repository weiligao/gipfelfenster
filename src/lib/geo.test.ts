import { describe, expect, it } from "vitest";
import { distanceKm, lv95ToLonLat, webMercatorToLonLat } from "./geo";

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

describe("lv95ToLonLat", () => {
  it("maps swisstopo's reference point in Bern and a point far from it", () => {
    const bern = lv95ToLonLat([2_600_000, 1_200_000]);
    expect(bern.lon).toBeCloseTo(7.438632, 4);
    expect(bern.lat).toBeCloseTo(46.951083, 4);
    // The example in swisstopo's description of the formulas: 8° 43' 49.80" E, 46° 02' 38.86" N.
    const ticino = lv95ToLonLat([2_700_000, 1_100_000]);
    expect(ticino.lon).toBeCloseTo(8.730499, 4);
    expect(ticino.lat).toBeCloseTo(46.044127, 4);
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
