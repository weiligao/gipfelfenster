import { describe, expect, it } from "vitest";
import type { PointDay } from "./day";
import { ACTIVITY_PROFILES } from "../activities";
import { tourWeather } from "./tour";

const SKI = ACTIVITY_PROFILES.skitouring;

const day = (snowDepthCm: number): PointDay => ({
  halves: [
    { code: 0, precipitationMm: 0, gustKmh: 20, windChillC: -5 },
    { code: 3, precipitationMm: 0, gustKmh: 30, windChillC: -8 },
  ],
  snowDepthCm,
  freshSnowCm: 0,
});

const TOUR = {
  accessPoints: [
    { id: 1, name: "Parkplatz", elevationM: 1400, forecastPage: null },
    { id: 2, name: "Dorf", elevationM: 1450, forecastPage: { place: "andermatt/6490", locality: "Andermatt" } },
  ],
  points: [
    {
      id: 3,
      kind: "summit" as const,
      name: "Gipfel",
      elevationM: 2900,
      forecastPage: { place: "gipfel", locality: null },
    },
  ],
};

describe("tourWeather", () => {
  it("lists the points with a forecast, access points first, each with its forecast page", () => {
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([
        [2, day(30)],
        [3, day(80)],
      ]),
    };
    expect(tourWeather(TOUR, weather, SKI)).toMatchObject({
      points: [
        {
          kind: "access-point",
          name: "Dorf",
          elevationM: 1450,
          forecastPage: { place: "andermatt/6490", locality: "Andermatt" },
          day: day(30),
        },
        {
          kind: "summit",
          name: "Gipfel",
          elevationM: 2900,
          forecastPage: { place: "gipfel", locality: null },
          day: day(80),
        },
      ],
      weather: { rating: "good", reasons: [] },
      // 30 cm at the start is fair for ski tours (from 40 cm good).
      conditions: { rating: "fair", reasons: [{ cause: "snow", value: 30, point: { name: "Dorf" } }] },
    });
  });

  it("is null when none of the tour's points has a forecast", () => {
    expect(tourWeather(TOUR, { asOf: "2026-12-14T04:40:00Z", points: new Map([[9, day(30)]]) }, SKI)).toBeNull();
  });
});
