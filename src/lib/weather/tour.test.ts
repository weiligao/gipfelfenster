import { describe, expect, it } from "vitest";
import type { PointDay } from "./day";
import { ACTIVITY_PROFILES } from "../activities";
import type { AvalancheDay } from "../avalanche/bulletin";
import type { MeasuredSnow } from "../snow/stations";
import { tourWeather } from "./tour";

const SKI = ACTIVITY_PROFILES.skitouring;

const day = (snowDepthCm: number): PointDay => ({
  halves: [
    { code: 0, rainMmH: 0, gustKmh: 20, windChillC: -5, maxTempC: 0, maxLpi: 0 },
    { code: 3, rainMmH: 0, gustKmh: 30, windChillC: -8, maxTempC: 0, maxLpi: 0 },
  ],
  snowDepthCm,
  freshSnowCm: 0,
  rainBeforeMm: 0,
  rainEarlierMm: 0,
  iceDays: null,
});

const TOUR = {
  id: 7,
  routePoints: [],
  aspects: ["N"],
  routeType: "round-trip" as const,
  waypointOrder: null,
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
      // 30 cm at the start is fair for ski tours (from 50 cm good).
      conditions: { rating: "fair", reasons: [{ cause: "snow", value: 30, point: { name: "Dorf" } }] },
      avalanche: null,
    });
  });

  it("adds the snow measured near a waypoint, with its station as source, and rates by the forecast alone", () => {
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([
        [2, day(30)],
        [3, day(80)],
      ]),
    };
    const snow: MeasuredSnow = {
      stations: {
        "slf-manual:2AN0": {
          network: "slf-manual",
          code: "2AN0",
          name: "Andermatt",
          elevationM: 1440,
          depthCm: 5,
          measuredAt: "2026-12-14T06:00:00.000Z",
        },
      },
      nodeStations: { "2": "slf-manual:2AN0" },
    };
    const result = tourWeather(TOUR, weather, SKI, null, snow);
    expect(result?.points.map((point) => point.measured)).toEqual([
      {
        value: snow.stations["slf-manual:2AN0"],
        source: { name: "SLF", url: expect.stringContaining("slf.ch") },
        license: { name: "CC BY 4.0", url: expect.any(String) },
        asOf: "2026-12-14T06:00:00.000Z",
        method: "stated",
      },
      null,
    ]);
    // 5 cm measured, but the forecast's 30 cm is what is rated.
    expect(result?.conditions).toEqual(tourWeather(TOUR, weather, SKI, null)?.conditions);
    // Only tours that need snow show it.
    for (const activity of ["hiking", "ice_climbing", "mountaineering"] as const) {
      const other = tourWeather(TOUR, weather, ACTIVITY_PROFILES[activity], null, snow);
      expect(other?.points.map((point) => point.measured)).toEqual([null, null]);
    }
  });

  it("lists the stations along the tour's line from low to high, only where the tour needs snow", () => {
    const weather = { asOf: "2026-12-14T04:40:00Z", points: new Map([[2, day(30)]]) };
    const station = (code: string, elevationM: number) => ({
      network: "slf-imis" as const,
      code,
      name: code,
      elevationM,
      depthCm: 60,
      measuredAt: "2026-12-14T06:00:00.000Z",
    });
    const stored = {
      stations: { "slf-imis:HIGH": station("HIGH", 2400), "slf-imis:LOW": station("LOW", 1900) },
      nodeStations: {},
    };
    const snow: MeasuredSnow = {
      ...stored,
      legStations: {
        [TOUR.id]: [
          { key: "slf-imis:HIGH", distanceKm: 0.4 },
          { key: "slf-imis:LOW", distanceKm: 2 },
        ],
      },
    };
    const result = tourWeather(TOUR, weather, SKI, null, snow);
    expect(result?.routeStations.map(({ station, distanceKm }) => [station.value.code, distanceKm])).toEqual([
      ["LOW", 2],
      ["HIGH", 0.4],
    ]);
    expect(result?.conditions).toEqual(tourWeather(TOUR, weather, SKI, null)?.conditions);
    expect(tourWeather(TOUR, weather, ACTIVITY_PROFILES.hiking, null, snow)?.routeStations).toEqual([]);
    // A version stored before lines were searched.
    expect(tourWeather(TOUR, weather, SKI, null, stored)?.routeStations).toEqual([]);
  });

  it("rates the weather along the route between the waypoints too, without listing it as a waypoint", () => {
    const wet = day(80);
    wet.halves[1].rainMmH = 9;
    const tour = {
      ...TOUR,
      routePoints: [
        { id: 20, km: 5, elevationM: 1850 },
        { id: 21, km: 9, elevationM: null },
      ],
    };
    // 21 has no forecast: a run before the import that added it.
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([
        [2, day(80)],
        [3, day(80)],
        [20, wet],
      ]),
    };
    const result = tourWeather(tour, weather, SKI, null);
    expect(tourWeather(TOUR, weather, SKI, null)?.weather.rating).toBe("good");
    expect(result?.weather).toMatchObject({
      rating: "poor",
      reasons: [
        { cause: "precipitation", value: 9, half: 1, point: { kind: "route-point", name: "5", elevationM: 1850 } },
      ],
    });
    expect(result?.points).toHaveLength(2);
    // Below the summit, the ground along the route isn't rated.
    expect(result?.conditions).toEqual(tourWeather(TOUR, weather, SKI, null)?.conditions);
  });

  it("rates the ground at the route's top too where no waypoint is as high", () => {
    const at = (elevationM: number) => ({ ...TOUR, routePoints: [{ id: 20, km: 5, elevationM }] });
    const weather = {
      asOf: "2026-12-14T04:40:00Z",
      points: new Map([
        [2, day(0)],
        [3, day(0)],
        [20, day(80)],
      ]),
    };
    const hiking = ACTIVITY_PROFILES.hiking;
    const result = tourWeather(at(9000), weather, hiking, null);
    expect(result?.conditions).toMatchObject({
      rating: "poor",
      reasons: [{ cause: "snow", value: 80, point: { kind: "route-point", name: "5" } }],
    });
    expect(result?.points).toHaveLength(2);
    expect(tourWeather(at(1000), weather, hiking, null)?.conditions?.rating).toBe("good");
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
    expect(result?.points.map((point) => [point.name, point.danger?.level, point.danger?.subdivision])).toEqual([
      ["Dorf", 2, null],
      ["Gipfel", 3, "minus"],
    ]);
    expect(result?.conditions).toMatchObject({ rating: "poor", reasons: [{ cause: "avalanche", value: 3 }] });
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

  it("rates the region's level where the tour lies outside every core zone, never lower", () => {
    // The only problem is above 2,200 m on north slopes; the tour faces south, and in the region
    // with a lower problem the region's level still counts.
    const south = { ...TOUR, aspects: ["S"] };
    const lower: AvalancheDay = {
      ...AVALANCHE,
      regions: {
        "2224": {
          name: "Südliche Urseren",
          level: 3,
          subdivision: null,
          problems: [{ level: 2, lowerM: null, upperM: 2400, aspects: ["S"] }],
        },
      },
      nodeRegions: { "2": "2224", "3": "2224" },
    };
    for (const bulletin of [AVALANCHE, lower]) {
      const result = tourWeather(south, WEATHER, SKI, bulletin);
      expect(result?.points.at(-1)?.danger?.level).toBe(3);
      expect(result?.conditions?.rating).toBe("poor");
      expect(result?.conditions?.reasons[0]).toMatchObject({ cause: "avalanche", value: 3 });
    }
  });

  it("leaves the danger out for activities it doesn't apply to", () => {
    const result = tourWeather(TOUR, WEATHER, { ...SKI, avalanche: null }, AVALANCHE);
    expect(result?.points.every((point) => point.danger === null)).toBe(true);
    expect(result?.avalanche).toBeNull();
  });
});

describe("tourWeather: the order of the points", () => {
  const places = {
    id: 7,
    routePoints: [],
    aspects: [],
    accessPoints: [
      { id: 1, name: "Bahnhof", elevationM: 900, forecastPage: null },
      { id: 2, name: "Passhöhe", elevationM: 1600, forecastPage: null },
    ],
    points: [
      { id: 3, kind: "summit" as const, name: "Gipfel", elevationM: 2400, forecastPage: null },
      { id: 4, kind: "hut" as const, name: "Hütte", elevationM: 1900, forecastPage: null },
      { id: 5, kind: "pass" as const, name: "Sattel", elevationM: null, forecastPage: null },
    ],
  };
  const weather = { asOf: "2026-12-14T04:40:00Z", points: new Map([1, 2, 3, 4, 5].map((id) => [id, day(80)])) };
  const names = (tour: Parameters<typeof tourWeather>[0]) =>
    tourWeather(tour, weather, SKI, null)?.points.map((point) => point.name);

  it("follows the source's line where it orders every point", () => {
    const tour = { ...places, routeType: "traverse" as const, waypointOrder: [2, 4, 3, 5, 1] };
    expect(names(tour)).toEqual(["Passhöhe", "Hütte", "Gipfel", "Sattel", "Bahnhof"]);
  });

  it("otherwise lists a round trip's access points first, then the points from lowest to highest", () => {
    // An order that misses a point is no order.
    const tour = { ...places, routeType: "round-trip" as const, waypointOrder: [1, 3] };
    expect(names(tour)).toEqual(["Bahnhof", "Passhöhe", "Hütte", "Gipfel", "Sattel"]);
  });

  it("puts a traverse's other end last", () => {
    const tour = { ...places, routeType: "traverse" as const, waypointOrder: null };
    expect(names(tour)).toEqual(["Bahnhof", "Hütte", "Gipfel", "Sattel", "Passhöhe"]);
  });
});
