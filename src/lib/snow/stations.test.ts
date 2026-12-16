import { describe, expect, it } from "vitest";
import { isCurrent, nearestStation, stationKey, type SnowStation } from "./stations";

// The Oberalppass (2,044 m) and stations around it; 0.01° of latitude is about 1.1 km.
const PASS = { lon: 8.671, lat: 46.659 };

function station(code: string, elevationM: number, dLatKm: number): SnowStation {
  return {
    network: "slf-imis",
    code,
    name: code,
    elevationM,
    position: { lon: PASS.lon, lat: PASS.lat + dLatKm / 111.2 },
  };
}

describe("nearestStation", () => {
  it("takes the station with the least distance plus elevation difference, 100 m counting as 1 km", () => {
    const near = station("NEAR", 2300, 2); // 2 km + 2.56 = 4.56
    const level = station("LEVEL", 2050, 4); // 4 km + 0.06 = 4.06
    expect(nearestStation(PASS, 2044, [near, level])).toBe(level);
  });

  it("leaves out stations more than 15 km away or 300 m higher or lower", () => {
    expect(nearestStation(PASS, 2044, [station("FAR", 2044, 15.5)])).toBeNull();
    expect(nearestStation(PASS, 2044, [station("HIGH", 2345, 1)])).toBeNull();
    expect(nearestStation(PASS, 2044, [station("LOW", 1743, 1)])).toBeNull();
    const edge = station("EDGE", 2344, 14.9);
    expect(nearestStation(PASS, 2044, [edge])).toBe(edge);
  });

  it("gives a waypoint without an elevation no station", () => {
    expect(nearestStation(PASS, null, [station("SAME", 2044, 0)])).toBeNull();
  });
});

describe("isCurrent", () => {
  const now = new Date("2026-12-16T08:00:00Z");

  it("counts measurements up to 3 days old", () => {
    expect(isCurrent("2026-12-13T08:00:00Z", now)).toBe(true);
    expect(isCurrent("2026-12-13T07:59:00Z", now)).toBe(false);
  });
});

describe("stationKey", () => {
  it("tells networks apart that use the same code", () => {
    expect(stationKey({ network: "meteoswiss-automatic", code: "GOS" })).not.toBe(
      stationKey({ network: "meteoswiss-manual", code: "GOS" }),
    );
  });
});
