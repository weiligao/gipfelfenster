import { describe, expect, it } from "vitest";
import {
  isCurrent,
  matchStations,
  MAX_KM,
  nearestStation,
  stationKey,
  stationsAlong,
  type SnowStation,
} from "./stations";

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

describe("stationsAlong", () => {
  /** North from the pass, climbing evenly from 1,000 m to 3,000 m over 10 km. */
  const line = [0, 5, 10].map((km) => ({
    lon: PASS.lon,
    lat: PASS.lat + km / 111.2,
    elevationM: 1000 + km * 200,
  }));

  it("finds a station between the waypoints, with its distance from the route at its elevation", () => {
    // At 2,000 m the route is 5 km from the start.
    expect(stationsAlong(line, [station("BETWEEN", 2000, 5)], [])).toEqual([
      { key: "slf-imis:BETWEEN", distanceKm: 0 },
    ]);
    // Beside the start, but at an elevation the route reaches only from 3.5 km on (within 300 m).
    expect(stationsAlong(line, [station("ABOVE", 2000, 0)], [])).toEqual([{ key: "slf-imis:ABOVE", distanceKm: 3.5 }]);
  });

  it("leaves out stations out of reach, and those at an elevation already shown", () => {
    expect(stationsAlong(line, [station("FAR", 1000, -MAX_KM - 1)], [])).toEqual([]);
    expect(stationsAlong(line, [station("HIGH", 3301, 10)], [])).toEqual([]);
    const shown = station("SHOWN", 2000, 5);
    expect(stationsAlong(line, [shown, station("SIMILAR", 2300, 6.5)], [shown])).toEqual([]);
  });

  it("takes every station at an elevation of its own, the nearest first", () => {
    const stations = [station("A", 1000, -1), station("B", 1400, 2), station("C", 1800, 4), station("D", 2200, 6)];
    expect(stationsAlong(line, stations, []).map(({ key }) => key)).toEqual([
      "slf-imis:B",
      "slf-imis:C",
      "slf-imis:D",
      "slf-imis:A",
    ]);
  });

  it("finds none along a line without elevations", () => {
    const flat = line.map((point) => ({ ...point, elevationM: null }));
    expect(stationsAlong(flat, [station("BETWEEN", 2000, 5)], [])).toEqual([]);
  });
});

describe("matchStations", () => {
  it("keeps only the stations used, and lists along a line those its own waypoints don't show", () => {
    const measured = [station("START", 1000, 0), station("BETWEEN", 2000, 5), station("UNUSED", 3500, 5)].map(
      (entry) => ({ station: entry, depthCm: 50, measuredAt: "2026-12-16T06:00:00.000Z" }),
    );
    const line = [0, 10].map((km) => ({ lon: PASS.lon, lat: PASS.lat + km / 111.2, elevationM: 1000 + km * 200 }));
    const result = matchStations(
      [{ id: 1, ...PASS, elevationM: 1000 }],
      [
        { legId: 7, line, nodeIds: [1] },
        { legId: 8, line, nodeIds: [] },
      ],
      measured,
    );
    expect(result.nodeStations).toEqual({ "1": "slf-imis:START" });
    expect(result.legStations?.["7"]?.map(({ key }) => key)).toEqual(["slf-imis:BETWEEN"]);
    expect(result.legStations?.["8"]?.map(({ key }) => key).sort()).toEqual(["slf-imis:BETWEEN", "slf-imis:START"]);
    expect(Object.keys(result.stations).sort()).toEqual(["slf-imis:BETWEEN", "slf-imis:START"]);
    expect(result.stations["slf-imis:START"]).not.toHaveProperty("position");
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
