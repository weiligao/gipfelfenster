import { describe, expect, it } from "vitest";
import type { PointDay } from "./day";
import { ACTIVITY_PROFILES } from "../activities";
import type { AvalancheDay } from "../avalanche/bulletin";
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
  aspects: ["N"],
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
    expect(tourWeather(TOUR, weather, SKI, null)).toMatchObject({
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
      avalanche: null,
    });
  });

  it("is null when none of the tour's points has a forecast", () => {
    expect(tourWeather(TOUR, { asOf: "2026-12-14T04:40:00Z", points: new Map([[9, day(30)]]) }, SKI, null)).toBeNull();
  });

  /** Start in one region at moderate, summit in another at considerable above 2,200 m on north slopes. */
  const AVALANCHE: AvalancheDay = {
    publishedAt: "2026-12-14T16:00:00Z",
    regions: {
      "2223": { name: "Nördliche Urseren", level: 2, subdivision: null, problems: [] },
      "2224": {
        name: "Südliche Urseren",
        level: 3,
        subdivision: "minus",
        problems: [{ level: 3, lowerM: 2200, upperM: null, aspects: ["N", "NE"] }],
      },
    },
    nodeRegions: { "2": "2223", "3": "2224" },
  };
  const WEATHER = {
    asOf: "2026-12-14T04:40:00Z",
    points: new Map([
      [2, day(80)],
      [3, day(80)],
    ]),
  };

  it("adds the danger at each point, rates it, and names each region it lies in", () => {
    const result = tourWeather(TOUR, WEATHER, SKI, AVALANCHE);
    expect(result?.points.map((point) => [point.name, point.danger?.level, point.danger?.inZone])).toEqual([
      ["Dorf", 2, true],
      ["Gipfel", 3, true],
    ]);
    expect(result?.conditions).toMatchObject({ rating: "fair", reasons: [{ cause: "avalanche", value: 3 }] });
    expect(result?.avalanche).toMatchObject({ source: { name: "SLF" }, asOf: "2026-12-14T16:00:00Z" });
    expect(result?.avalanche?.value).toEqual([
      { id: "2223", name: "Nördliche Urseren" },
      { id: "2224", name: "Südliche Urseren" },
    ]);
  });

  it("reads a day stored before problem types and texts were dropped", () => {
    // Rows written by the earlier pipeline stay until its next run replaces them. In the database they are JSON.
    const stored = {
      ...AVALANCHE,
      regions: {
        ...AVALANCHE.regions,
        "2224": {
          ...AVALANCHE.regions["2224"],
          problems: [
            {
              type: "wind_slab",
              period: "all_day",
              level: 3,
              lowerM: 2200,
              upperM: null,
              aspects: ["N", "NE"],
              text: 0,
            },
          ],
        },
      },
      texts: ["Triebschnee ist störanfällig."],
    } as unknown as AvalancheDay;
    expect(tourWeather(TOUR, WEATHER, SKI, stored)).toEqual(tourWeather(TOUR, WEATHER, SKI, AVALANCHE));
  });

  it("rates a south-facing tour outside the core zone one level lower", () => {
    const result = tourWeather({ ...TOUR, aspects: ["S"] }, WEATHER, SKI, AVALANCHE);
    expect(result?.points[1]?.danger).toMatchObject({ level: 3, inZone: false, ratedLevel: 2 });
    expect(result?.conditions?.rating).toBe("good");
  });

  it("leaves the danger out for activities it doesn't apply to", () => {
    const result = tourWeather(TOUR, WEATHER, { ...SKI, avalanche: null }, AVALANCHE);
    expect(result?.points.every((point) => point.danger === null)).toBe(true);
    expect(result?.avalanche).toBeNull();
  });
});
