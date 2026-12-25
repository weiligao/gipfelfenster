import { describe, expect, it } from "vitest";
import { isCurrent, matchStations, MAX_KM, stationKey, stationsNear, type SnowStation } from "./stations";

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

describe("stationsNear", () => {
  /** A start at 1,400 m and a hut at 2,000 m, 3 km further north. */
  const start = { ...PASS, id: 1, elevationM: 1400 };
  const hut = { lon: PASS.lon, lat: PASS.lat + 3 / 111.2, id: 2, elevationM: 2000 };

  it("gives a station to the nearest waypoint at about its elevation, once", () => {
    // Both are in reach at 1,700 m; the start is nearer.
    expect(stationsNear([hut, start], [station("BOTH", 1700, 1)])).toEqual([
      { key: "slf-imis:BOTH", nodeId: 1, distanceKm: 1 },
    ]);
    // Beside the start, but 600 m above it.
    expect(stationsNear([start, hut], [station("ABOVE", 2000, 0)])).toEqual([
      { key: "slf-imis:ABOVE", nodeId: 2, distanceKm: 3 },
    ]);
  });

  it("takes every station in reach, also two at the same elevation", () => {
    const stations = [station("A", 2000, 3), station("B", 2050, 3.5), station("C", 2300, 4.5)];
    expect(stationsNear([hut], stations).map(({ key }) => key)).toEqual(["slf-imis:A", "slf-imis:B", "slf-imis:C"]);
  });

  it("leaves out stations more than 5 km away or 300 m higher or lower", () => {
    const pass = [{ ...PASS, id: 1, elevationM: 2044 }];
    expect(stationsNear(pass, [station("FAR", 2044, MAX_KM + 0.5)])).toEqual([]);
    expect(stationsNear(pass, [station("HIGH", 2345, 1), station("LOW", 1743, 1)])).toEqual([]);
    expect(stationsNear(pass, [station("EDGE", 2344, 4.9)])).toEqual([
      { key: "slf-imis:EDGE", nodeId: 1, distanceKm: 4.9 },
    ]);
  });

  it("finds none for a waypoint without an elevation", () => {
    expect(stationsNear([{ ...PASS, id: 1, elevationM: null }], [station("SAME", 2044, 0)])).toEqual([]);
  });
});

describe("matchStations", () => {
  it("lists each tour's stations and keeps only the stations used", () => {
    const measured = [station("LOW", 1000, 0), station("HIGH", 2000, 0), station("UNUSED", 3500, 0)].map((entry) => ({
      station: entry,
      depthCm: 50,
      measuredAt: "2026-12-16T06:00:00.000Z",
    }));
    const result = matchStations(
      [
        { legId: 7, places: [1000, 2000].map((elevationM) => ({ ...PASS, id: elevationM, elevationM })) },
        { legId: 8, places: [{ ...PASS, id: 2000, elevationM: 2000 }] },
        { legId: 9, places: [{ ...PASS, id: 2600, elevationM: 2600 }] },
      ],
      measured,
    );
    const at = (code: string, nodeId: number) => ({ key: `slf-imis:${code}`, nodeId, distanceKm: 0 });
    expect(result.legStations).toEqual({ "7": [at("LOW", 1000), at("HIGH", 2000)], "8": [at("HIGH", 2000)] });
    expect(Object.keys(result.stations).sort()).toEqual(["slf-imis:HIGH", "slf-imis:LOW"]);
    expect(result.stations["slf-imis:LOW"]).not.toHaveProperty("position");
    // Releases up to 1.19 read it.
    expect(result.nodeStations).toEqual({});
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
