import { describe, expect, it } from "vitest";
import imisMeasurements from "./fixtures/imis-measurements-2026-12-16.json";
import imisStations from "./fixtures/imis-stations-2026-12-16.json";
import studyPlotMeasurements from "./fixtures/study-plot-measurements-2026-12-16.json";
import studyPlotStations from "./fixtures/study-plot-stations-2026-12-16.json";
import { latestSlfDepths, parseSlfStations, slfStationUrl } from "./measurements";

describe("parseSlfStations", () => {
  it("keeps the IMIS stations that measure snow depth, not wind stations or drift gauges", () => {
    const stations = parseSlfStations(imisStations, "slf-imis");
    const codes = stations.map((station) => station.code);
    expect(codes).toContain("GOS2");
    expect(codes).toContain("PLD3"); // SNOW_SLOPE
    expect(codes).not.toContain("LAU1"); // WIND
    expect(codes).not.toContain("ADE3"); // FLOWCAPT
    expect(stations.find((station) => station.code === "GOS2")).toEqual({
      network: "slf-imis",
      code: "GOS2",
      name: expect.any(String),
      elevationM: 2325,
      position: { lon: expect.any(Number), lat: expect.any(Number) },
    });
  });

  it("keeps every manual station", () => {
    expect(parseSlfStations(studyPlotStations, "slf-manual")).toHaveLength(studyPlotStations.length);
  });
});

describe("latestSlfDepths", () => {
  it("takes each station's latest snow depth, rounded to centimeters", () => {
    const depths = latestSlfDepths(imisMeasurements);
    // GOS2 read 1.7 cm at 07:00 and 2.0 cm at 07:30 UTC.
    expect(depths.get("GOS2")).toEqual({ depthCm: 2, measuredAt: "2026-12-16T07:30:00.000Z" });
    // Wind stations have no snow depth.
    expect(depths.has("LAU1")).toBe(false);
  });

  it("reads the manual stations' morning reading", () => {
    const depths = latestSlfDepths(studyPlotMeasurements);
    expect(depths.size).toBe(studyPlotMeasurements.length);
    expect([...depths.values()].every((depth) => depth.measuredAt === "2026-12-16T06:00:00.000Z")).toBe(true);
  });

  it("reads a sensor's reading below zero over bare ground as no snow", () => {
    const depths = latestSlfDepths([{ station_code: "X", measure_date: "2026-12-16T07:30:00Z", HS: -2.4 }]);
    expect(depths.get("X")?.depthCm).toBe(0);
  });
});

describe("slfStationUrl", () => {
  it("links an automatic and an observer station on White Risk", () => {
    expect(slfStationUrl("slf-imis", "TUM2", "de")).toBe(
      "https://whiterisk.ch/de/conditions/measurements/station/IMIS/TUM2",
    );
    expect(slfStationUrl("slf-manual", "2AN0", "en")).toBe(
      "https://whiterisk.ch/en/conditions/measurements/station/BEOB/2AN0",
    );
  });
});
