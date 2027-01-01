import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Tour } from "@/lib/tours/loaded";
import { PACK_FORMAT } from "@/lib/tours/pack";
import { parseTourSearch } from "@/lib/tour-search";
import { encodeBikeRow } from "@/lib/travel/bike-rows";
import type { Journey } from "@/lib/travel/profile";
import { encodeTravelRow } from "@/lib/travel/rows";
import { findTour, loadSameAs, loadTours } from "@/server/tours/load";
import { encodeCatchments } from "@/server/travel/catchments";
import {
  loadBikeHubLegs,
  loadBikeTravelDay,
  loadCatchments,
  loadHubLegs,
  loadStopNames,
  loadTravelDay,
} from "@/server/travel/store";
import { loadWeatherDay } from "@/server/weather/store";
import { loadAvalancheDay } from "@/server/avalanche/store";
import { loadMeasuredSnow } from "@/server/snow/store";
import { loadRecentReports } from "@/server/reports/store";
import { liveVersions, type Versions } from "@/server/versions";
import { loadWildlifeZones } from "@/server/wildlife/store";
import type {
  findStations as FindStationsFn,
  searchDay as SearchDayFn,
  countOtherActivities as CountOtherActivitiesFn,
  searchMarkers as SearchMarkersFn,
  searchTour as SearchTourFn,
  searchTourPage as SearchTourPageFn,
  listedAs as ListedAsFn,
  searchFavorites as SearchFavoritesFn,
} from "./search";

type SearchDay = typeof SearchDayFn;

// Next's data cache is tested by Next; here every call goes straight to the database.
const cacheKeys = vi.hoisted((): (string[] | undefined)[] => []);
/** What the data cache still has of the versions, however old, as it answers with an expired entry; null: nothing. */
const cachedVersions = vi.hoisted((): { entry: { readAt: number; versions: unknown } | null } => ({ entry: null }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...args: unknown[]) => Promise<unknown>, keyParts?: string[]) => {
    cacheKeys.push(keyParts);
    return async (...args: unknown[]) =>
      (keyParts?.[0] === "versions-read-at" ? cachedVersions.entry : null) ?? fn(...args);
  },
}));
vi.mock("@/server/db/client", () => ({ appDb: () => ({}) }));
vi.mock("@/server/tours/load", () => ({ findTour: vi.fn(), loadSameAs: vi.fn(), loadTours: vi.fn() }));
vi.mock("@/server/versions", () => ({ liveVersions: vi.fn() }));
vi.mock("@/server/travel/store", () => ({
  loadTravelDay: vi.fn(),
  loadCatchments: vi.fn(),
  loadHubLegs: vi.fn(),
  loadBikeTravelDay: vi.fn(),
  loadBikeHubLegs: vi.fn(),
  loadStopNames: vi.fn(),
}));
vi.mock("@/server/weather/store", () => ({ loadWeatherDay: vi.fn() }));
vi.mock("@/server/avalanche/store", () => ({ loadAvalancheDay: vi.fn() }));
vi.mock("@/server/snow/store", () => ({ loadMeasuredSnow: vi.fn() }));
vi.mock("@/server/wildlife/store", () => ({ loadWildlifeZones: vi.fn() }));
vi.mock("@/server/reports/store", () => ({ loadRecentReports: vi.fn() }));

const STATED = { ascentMin: 180, descentMin: null, walkingMin: null, walkingBackMin: null, distanceKm: null };

const TOUR: Tour = {
  id: 1,
  activity: "skitouring",
  title: "Testtour",
  lang: "de",
  titles: null,
  sources: [
    { source: "camptocamp", url: "https://www.camptocamp.org/routes/1/de", fetchedAt: "2026-12-14T03:00:00.000Z" },
  ],
  alsoAt: [],
  routeType: "round-trip",
  oneWay: false,
  grade: null,
  ascentM: 1000,
  descentM: 1000,
  distanceKm: null,
  highestPointM: 2500,
  climbFrom: null,
  aspects: ["N"],
  skiStyles: [],
  waypointOrder: null,
  accessPoints: [
    {
      id: 10,
      name: "Gruebe",
      elevationM: 1650,
      position: { lon: 7.49, lat: 46.52 },
      forecastPage: { place: "andermatt/6490", locality: "Andermatt" },
      stops: [{ id: "8501001", name: "Gruebe" }],
      kind: null,
      stopIsThere: true,
      remote: null,
    },
  ],
  hasLine: true,
  variants: [],
  approachUrl: null,
  points: [
    { id: 11, kind: "summit", name: "Gipfel", elevationM: 2500, position: { lon: 7.5, lat: 46.5 }, forecastPage: null },
  ],
};

const WEATHER_META = {
  version: 7,
  computedAt: "2026-12-14T04:40:00.000Z",
  firstDate: "2026-12-14",
  lastDate: "2026-12-18",
};
// Clear morning, overcast afternoon, 60 cm of snow, 12 cm fresh: good weather and conditions.
const PACKED = [0, 0, 20, -6, 3, 0, 25, -8, 60, 12];

const META = { version: 3, computedAt: "2026-12-14T02:00:00.000Z", firstDate: "2026-12-14", lastDate: "2026-12-27" };

const AVALANCHE_META = {
  version: 2,
  computedAt: "2026-12-14T16:15:00.000Z",
  firstDate: "2026-12-14",
  lastDate: "2026-12-15",
};
/** Considerable everywhere in the region of both points. */
const AVALANCHE = {
  publishedAt: "2026-12-14T16:00:00Z",
  regions: { "2224": { name: "Südliche Urseren", level: 3 as const, subdivision: null, problems: [] } },
  texts: [],
  nodeRegions: { "10": "2224", "11": "2224" },
};

/** The tour has a station nearby. */
const SNOW = {
  stations: {
    "slf-imis:GAD2": {
      network: "slf-imis" as const,
      code: "GAD2",
      name: "Gadmen",
      elevationM: 1800,
      depthCm: 25,
      measuredAt: "2026-12-14T06:30:00.000Z",
    },
  },
  legStations: { [TOUR.id]: [{ key: "slf-imis:GAD2", nodeId: 10, distanceKm: 1.2 }] },
};

/** Two reports of the tour: one from three days before today, one from three weeks before. */
const REPORTS = {
  reports: {
    "5": {
      id: 5,
      url: "https://www.camptocamp.org/outings/5",
      date: "2026-12-11",
      rating: "good" as const,
      routeIds: [1],
      activities: ["skitouring" as const],
    },
    "6": {
      id: 6,
      url: "https://www.camptocamp.org/outings/6",
      date: "2026-11-23",
      rating: "poor" as const,
      routeIds: [1],
      activities: ["skitouring" as const],
    },
  },
  tours: { "1": [5, 6] },
};

let versions: Versions;
/** A job saves a new version: the next read of `meta` returns it. */
function setVersions(next: Partial<Versions>) {
  versions = { ...versions, ...next };
}

beforeEach(() => {
  vi.mocked(loadRecentReports).mockReset();
  vi.mocked(loadRecentReports).mockResolvedValue(REPORTS);
  vi.mocked(loadMeasuredSnow).mockReset();
  vi.mocked(loadMeasuredSnow).mockResolvedValue(SNOW);
  versions = {
    tours: "2026-12-14T03:00:00.000Z",
    travel: META,
    weather: WEATHER_META,
    avalanche: null,
    snow: null,
    reports: null,
    closures: null,
    firing: null,
    wildlife: null,
    links: null,
    walks: null,
  };
  vi.mocked(liveVersions).mockReset();
  vi.mocked(liveVersions).mockImplementation(async () => versions);
  vi.mocked(loadTours).mockReset();
  vi.mocked(loadTours).mockResolvedValue([TOUR]);
  vi.mocked(loadTravelDay).mockReset();
  vi.mocked(loadWeatherDay).mockReset();
  vi.mocked(loadWeatherDay).mockResolvedValue({ "10": PACKED, "11": PACKED });
  vi.mocked(loadAvalancheDay).mockReset();
  vi.mocked(loadAvalancheDay).mockResolvedValue(AVALANCHE);
  const encode = (departure: number, arrival: number) =>
    Buffer.from(encodeTravelRow(new Map([["8501001", [{ departure, arrival }]]]))).toString("base64");
  vi.mocked(loadTravelDay).mockResolvedValue({ out: encode(390, 540), back: encode(1020, 1170) });
  vi.mocked(loadCatchments).mockReset();
  vi.mocked(loadCatchments).mockResolvedValue(null);
  vi.mocked(loadHubLegs).mockReset();
  vi.mocked(loadStopNames).mockReset();
  vi.mocked(loadStopNames).mockResolvedValue([
    ["8500999", "Daheim"],
    ["8599999", "Nirgends"],
  ]);
});

// Each test gets a fresh module, so nothing stays in its memory from the test before.
let searchDay: SearchDay;
let countOtherActivities: typeof CountOtherActivitiesFn;
let searchMarkers: typeof SearchMarkersFn;
let searchTour: typeof SearchTourFn;
let searchTourPage: typeof SearchTourPageFn;
let listedAs: typeof ListedAsFn;
let searchFavorites: typeof SearchFavoritesFn;
let findStations: typeof FindStationsFn;
beforeEach(async () => {
  vi.resetModules();
  cacheKeys.length = 0;
  cachedVersions.entry = null;
  ({
    searchDay,
    countOtherActivities,
    searchMarkers,
    searchTour,
    searchTourPage,
    listedAs,
    searchFavorites,
    findStations,
  } = await import("./search"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("searchMarkers", () => {
  it("answers the same search with a marker at the highest waypoint and the day's ratings", async () => {
    expect(await searchMarkers(parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).toEqual([
      { id: 1, title: "Testtour", position: { lon: 7.5, lat: 46.5 }, weather: "good", conditions: "good", fits: true },
    ]);
  });

  it("has no ratings on a day without a forecast", async () => {
    const [marker] = await searchMarkers(parseTourSearch({ activity: "ski-tour", date: "2026-12-24" }), "2026-12-14");
    expect(marker).toMatchObject({ weather: null, conditions: null });
  });

  it("puts a tour without a waypoint at its access point", async () => {
    vi.mocked(loadTours).mockResolvedValue([{ ...TOUR, points: [] }]);
    const [marker] = await searchMarkers(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(marker?.position).toEqual({ lon: 7.49, lat: 46.52 });
  });

  it("leaves out what the list leaves out", async () => {
    vi.mocked(loadTravelDay).mockResolvedValue(null);
    vi.mocked(loadWeatherDay).mockResolvedValue({ "10": PACKED, "11": [0, 0, 90, -6, 3, 0, 90, -8, 60, 12] });
    expect(await searchMarkers(parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).toEqual([]);
    expect(await searchMarkers(parseTourSearch({ activity: "ski-tour", weather: "any" }), "2026-12-14")).toMatchObject([
      { weather: "poor" },
    ]);
  });

  it("has every page's tours", async () => {
    vi.mocked(loadTours).mockResolvedValue(Array.from({ length: 45 }, (_, i) => ({ ...TOUR, id: i + 1 })));
    expect(await searchMarkers(parseTourSearch({ activity: "ski-tour", page: "2" }), "2026-12-14")).toHaveLength(45);
  });
});

describe("searchTour", () => {
  it("has the values the list shows for the tour", async () => {
    const { results } = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(await searchTour(1, parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).toEqual({
      ...results.tours[0],
      moreRoutes: [],
      group: [1],
    });
  });

  it("has the title in the visitor's language, the source's otherwise", async () => {
    vi.mocked(loadTours).mockResolvedValue([{ ...TOUR, titles: { fr: "Course test" } }]);
    const titleIn = async (...locale: [] | ["fr" | "it"]) =>
      (await searchTour(1, parseTourSearch({ activity: "ski-tour" }), "2026-12-14", ...locale))?.title;
    expect(await titleIn()).toBe("Testtour");
    expect(await titleIn("fr")).toBe("Course test");
    expect(await titleIn("it")).toBe("Testtour");
  });

  it("finds a tour the filters leave out, and is null for an unknown one", async () => {
    expect(await searchTour(2, parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).toBeNull();
    expect(
      await searchTour(1, parseTourSearch({ activity: "ski-tour", type: "traverse" }), "2026-12-14"),
    ).toMatchObject({ id: 1 });
  });
});

it("has a variant's travel time and ratings, without its waypoints' values", async () => {
  const variant = { ...TOUR, id: 2, variants: [1] };
  vi.mocked(loadTours).mockResolvedValue([{ ...TOUR, variants: [2] }, variant]);
  const found = await searchTour(1, parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
  const [route] = found?.moreRoutes ?? [];
  expect(route).toMatchObject({ id: 2, travel: { minutes: found?.travel?.minutes }, remoteEnds: [] });
  expect(Object.keys(route?.weather?.value ?? {})).toEqual(["weather", "conditions", "snowCm"]);
});

describe("searchTourPage", () => {
  const search = { date: null, from: null };

  it("finds a tour by its ID alone, with the day it is shown for", async () => {
    const AT_STOP = { id: TOUR.points[0]?.id ?? 0, stop: { id: "8501001", name: "Gruebe" } };
    const stops = { [AT_STOP.id]: AT_STOP.stop };
    vi.mocked(findTour).mockResolvedValue({
      activity: "skitouring",
      listedAs: 1,
      stated: STATED,
      surface: null,
      stops,
      stopDistances: [],
    });
    const listed = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    const page = await searchTourPage(1, search, "2026-12-14");
    expect(page).toMatchObject({
      tour: { id: 1, moreRoutes: [] },
      stated: { value: STATED, method: "stated", source: { name: "Camptocamp", url: TOUR.sources[0].url } },
      stages: { previous: [], next: [] },
      waypoints: [...TOUR.accessPoints, ...TOUR.points].map(({ id }) => ({
        id,
        stop: id === AT_STOP.id ? AT_STOP.stop : null,
      })),
      date: listed.date,
      withWeather: true,
      forecast: listed.forecast,
    });
    expect(vi.mocked(loadTours).mock.calls[0]?.[1]).toBe("skitouring");
  });

  it("has the walks between the stops and the tour, in the direction one goes", async () => {
    const [start] = TOUR.accessPoints;
    const stopId = start?.stops[0]?.id ?? "";
    const climb = { ascentM: 120, descentM: 30 };
    vi.mocked(findTour).mockResolvedValue({
      activity: "skitouring",
      listedAs: 1,
      stated: STATED,
      surface: null,
      stops: {},
      stopDistances: [{ placeId: start?.id ?? 0, stopId, distanceM: 1800, climb }],
    });
    setVersions({ walks: { inputs: "a", computedAt: "2026-12-14T02:10:00.000Z" } });
    expect(await searchTourPage(1, search, "2026-12-14")).toMatchObject({
      out: {
        walk: {
          value: { distanceM: 1800, climb: { ascentM: 30, descentM: 120 } },
          method: "calculated",
          asOf: "2026-12-14T02:10:00.000Z",
        },
      },
      back: { walk: { value: { distanceM: 1800, climb } } },
    });
  });

  it("has the wildlife zones of a tour on snow, which no search reads", async () => {
    vi.mocked(loadWildlifeZones).mockResolvedValue({ zones: {}, tours: {} });
    setVersions({ wildlife: { version: 4, computedAt: "2026-12-15T04:50:00.000Z" } });
    await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(loadWildlifeZones).not.toHaveBeenCalled();
    vi.mocked(findTour).mockResolvedValue({
      activity: "skitouring",
      listedAs: 1,
      stated: STATED,
      surface: null,
      stops: {},
      stopDistances: [],
    });
    expect(await searchTourPage(1, search, "2026-12-14")).toMatchObject({
      wildlife: { value: { zones: [], outOfSeason: [] }, asOf: "2026-12-15T04:50:00.000Z", method: "stated" },
    });
    vi.mocked(loadWildlifeZones).mockClear();
    vi.mocked(findTour).mockResolvedValue({
      activity: "hiking",
      listedAs: 1,
      stated: STATED,
      surface: null,
      stops: {},
      stopDistances: [],
    });
    expect(await searchTourPage(1, search, "2026-12-14")).toMatchObject({ wildlife: null });
    expect(loadWildlifeZones).not.toHaveBeenCalled();
  });

  it("has the surface of a tour that has one, as calculated", async () => {
    const surface = { paved: 1, unpaved: 3, singleTrail: 0, unknown: 0 };
    vi.mocked(findTour).mockResolvedValue({
      activity: "skitouring",
      listedAs: 1,
      stated: STATED,
      surface,
      stops: {},
      stopDistances: [],
    });
    expect(await searchTourPage(1, search, "2026-12-14")).toMatchObject({
      surface: { value: surface, method: "calculated" },
    });
  });

  it("names the tour another entry is listed under", async () => {
    vi.mocked(findTour).mockResolvedValue({
      activity: "skitouring",
      listedAs: 1,
      stated: STATED,
      surface: null,
      stops: {},
      stopDistances: [],
    });
    expect(await searchTourPage(2, search, "2026-12-14")).toEqual({ listedAs: 1 });
  });

  it("is null for an unknown tour, and doesn't ask the database for what can't be an ID", async () => {
    vi.mocked(findTour).mockReset();
    vi.mocked(findTour).mockResolvedValue(null);
    expect(await searchTourPage(99, search, "2026-12-14")).toBeNull();
    expect(findTour).toHaveBeenCalledTimes(1);
    for (const id of [Number("abc"), 0, 1.5, 2 ** 31]) {
      expect(await searchTourPage(id, search, "2026-12-14")).toBeNull();
    }
    expect(findTour).toHaveBeenCalledTimes(1);
  });
});

describe("listedAs", () => {
  it("is the tour another one is the same as, read once per import", async () => {
    vi.mocked(loadSameAs)
      .mockReset()
      .mockResolvedValue([[5, 1]]);
    const [first, again] = [await listedAs(), await listedAs()];
    expect([first(5), first(1), again(9)]).toEqual([1, 1, 9]);
    expect(loadSameAs).toHaveBeenCalledOnce();
  });
});

describe("searchFavorites", () => {
  const FAVORITE = [{ id: 1, activity: "skitouring" as const }];

  it("has a tour on every day with a forecast from today on, whatever the default filters say", async () => {
    vi.mocked(loadTours).mockResolvedValue([{ ...TOUR, accessPoints: [] }]);
    setVersions({ avalanche: AVALANCHE_META });
    const { tours, origin } = await searchFavorites(FAVORITE, null, "2026-12-15", "de");
    expect(origin.name).toBe("Zürich HB");
    expect(tours).toHaveLength(1);
    expect(tours[0]?.days.map(({ date }) => date)).toEqual(["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    // The bulletin covers the 14th and 15th.
    expect(tours[0]?.days.map(({ isDangerUnknown }) => isDangerUnknown)).toEqual([false, true, true, true]);
    expect(Object.keys(tours[0]?.days[0]?.weather?.value ?? {})).toEqual(["weather", "conditions", "snowCm"]);
  });

  it("shows tomorrow when the forecast has run out", async () => {
    const { tours } = await searchFavorites(FAVORITE, null, "2026-12-20", "de");
    expect(tours[0]?.days).toMatchObject([{ date: "2026-12-21", withWeather: false, weather: null }]);
  });
});

describe("countOtherActivities", () => {
  const load = (perActivity: Partial<Record<string, string[]>>) =>
    vi
      .mocked(loadTours)
      .mockImplementation(async (_db, activity) =>
        (perActivity[activity] ?? []).map((title, i) => ({ ...TOUR, id: i + 1, activity, title })),
      );

  it("counts the tours of that name in each other activity, whatever the filters say", async () => {
    load({ skitouring: ["Testhorn"], hiking: ["Testhorn", "Kleines Testhorn", "Spitz"], rock_climbing: ["Spitz"] });
    const search = parseTourSearch({ activity: "ski-tour", q: "testhorn", "ascent-max": "100" });
    expect(await countOtherActivities(search, "de")).toEqual([{ activity: "hiking", count: 2 }]);
  });

  it("reads no tours without a name", async () => {
    vi.mocked(loadTours).mockClear();
    expect(await countOtherActivities(parseTourSearch({ activity: "ski-tour", q: "–" }), "de")).toEqual([]);
    expect(loadTours).not.toHaveBeenCalled();
  });
});

describe("searchDay", () => {
  it("keys the cached tours by their form, so a deployment never reads an older one", () => {
    expect(cacheKeys).toContainEqual(["tours", String(PACK_FORMAT)]);
  });

  it("names every cached loader differently, so none reads another's entries", () => {
    // Loaders share one function, so without a name their keys would differ only by arguments.
    const names = cacheKeys.map((key) => key?.[0]);
    expect(names).not.toContain(undefined);
    expect(new Set(names).size).toBe(names.length);
  });

  it("searches tomorrow by default, with that day's travel times", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(day.date).toBe("2026-12-15");
    expect(day.withTravel).toBe(true);
    expect(day.travelDates).toEqual({
      firstDate: "2026-12-14",
      lastDate: "2026-12-27",
      computedAt: META.computedAt,
    });
    expect(loadTravelDay).toHaveBeenCalledWith({}, 3, "8503000", "2026-12-15");
    expect(day.results.tours[0]?.travel?.minutes).toBe(300);
    expect(day.results.total).toBe(1);
  });

  describe("from a home stop that isn't a hub", () => {
    const HOME = { id: "8500999", name: "Daheim" };
    const row = (stop: string, departure: number, arrival: number) =>
      Buffer.from(encodeTravelRow(new Map([[stop, [{ departure, arrival }]]]))).toString("base64");

    const SEARCH = parseTourSearch({ activity: "ski-tour", from: HOME.id });

    beforeEach(() => {
      // Its hubs are Zürich HB (7 minutes to change) and Luzern (5 minutes).
      const catchments = new Map([
        [
          HOME.id,
          [
            { id: "8503000", change: 7 },
            { id: "8505000", change: 5 },
          ],
        ],
      ]);
      vi.mocked(loadCatchments).mockResolvedValue(Buffer.from(encodeCatchments(catchments)).toString("base64"));
      vi.mocked(loadTravelDay).mockImplementation(async (_db, _version, hub) =>
        hub === "8503000"
          ? { out: row("8501001", 390, 540), back: row("8501001", 1020, 1170) }
          : { out: row("8501001", 400, 520), back: row("8501001", 1030, 1150) },
      );
      vi.mocked(loadHubLegs).mockImplementation(async (_db, _version, hub) =>
        hub === "8503000"
          ? { "to-hub": row(HOME.id, 300, 380), "from-hub": row(HOME.id, 1180, 1260) }
          : { "to-hub": row(HOME.id, 330, 395), "from-hub": row(HOME.id, 1160, 1230) },
      );
    });

    it("joins its legs with its hubs' journeys and takes the faster hub", async () => {
      const day = await searchDay(SEARCH, "2026-12-14");
      expect(day.origin).toEqual(HOME);
      expect(day.withTravel).toBe(true);
      expect(loadCatchments).toHaveBeenCalledWith({}, 3, "2026-12-15");
      expect(loadHubLegs).toHaveBeenCalledWith({}, 3, "8505000", "2026-12-15");
      // Through Luzern: 05:30 to 08:40 there (a 5-minute change at 06:35), 17:10 to 20:30 back.
      expect(day.results.tours[0]?.travel).toMatchObject({
        out: { departure: 330, arrival: 520, via: { id: "8505000", name: "Luzern" } },
        back: { departure: 1030, arrival: 1230, via: { id: "8505000", name: "Luzern" } },
        minutes: 390,
      });
    });

    it("joins the journeys that take a bike for a tour with one, with the notes of both", async () => {
      vi.mocked(loadTours).mockResolvedValue([{ ...TOUR, activity: "mountain_biking" }]);
      const bike = (stop: string, normal: [number, number], journey: Journey) =>
        Buffer.from(
          encodeBikeRow(
            new Map([[stop, [journey]]]),
            new Map([[stop, [{ departure: normal[0], arrival: normal[1] }]]]),
          ),
        ).toString("base64");
      vi.mocked(loadBikeTravelDay).mockResolvedValue({
        out: row("8501001", 400, 520),
        back: row("8501001", 1030, 1150),
        "bike-out": bike("8501001", [400, 520], { departure: 420, arrival: 560, notes: 4 }),
        "bike-back": bike("8501001", [1030, 1150], { departure: 1030, arrival: 1150 }),
      });
      vi.mocked(loadBikeHubLegs).mockResolvedValue({
        "to-hub": row(HOME.id, 330, 395),
        "from-hub": row(HOME.id, 1160, 1230),
        "bike-to-hub": bike(HOME.id, [330, 395], { departure: 330, arrival: 395, notes: 1 }),
        "bike-from-hub": bike(HOME.id, [1160, 1230], { departure: 1160, arrival: 1230 }),
      });
      const day = await searchDay(
        parseTourSearch({ activity: "mountain-bike-tour", from: HOME.id, weather: "any", conditions: "any" }),
        "2026-12-14",
      );
      expect(loadTravelDay).not.toHaveBeenCalled();
      const travel = day.results.tours[0]?.travel;
      expect(travel?.out).toMatchObject({ departure: 330, arrival: 560, notes: 5 });
      expect(travel?.back).toMatchObject({ departure: 1030, arrival: 1230 });
      expect(travel?.back.notes).toBeUndefined();
    });

    it("keeps the catchments and its legs in memory", async () => {
      await searchDay(SEARCH, "2026-12-14");
      await searchDay({ ...SEARCH, ascentM: { min: null, max: 1500 } }, "2026-12-14");
      expect(loadStopNames).toHaveBeenCalledTimes(1);
      expect(loadCatchments).toHaveBeenCalledTimes(1);
      expect(loadHubLegs).toHaveBeenCalledTimes(2);
    });

    it("has no travel from a stop without hubs", async () => {
      const day = await searchDay(parseTourSearch({ activity: "ski-tour", from: "8599999" }), "2026-12-14");
      expect(day.origin.name).toBe("Nirgends");
      expect(day.withTravel).toBe(false);
      expect(loadTravelDay).not.toHaveBeenCalled();
      expect(loadHubLegs).not.toHaveBeenCalled();
    });
  });

  describe("the station travel starts from", () => {
    it("is Zürich HB without one in the URL", async () => {
      const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
      expect(day.origin).toEqual({ id: "8503000", name: "Zürich HB" });
      expect(loadStopNames).not.toHaveBeenCalled();
    });

    it("names a hub from the hub list, and travels from it", async () => {
      const day = await searchDay(parseTourSearch({ activity: "ski-tour", from: "8509000" }), "2026-12-14");
      expect(day.origin).toEqual({ id: "8509000", name: "Chur" });
      expect(loadStopNames).not.toHaveBeenCalled();
      expect(loadTravelDay).toHaveBeenCalledWith({}, 3, "8509000", "2026-12-15");
    });

    it("is Zürich HB for a number of no stop, as if none were set", async () => {
      const day = await searchDay(parseTourSearch({ activity: "ski-tour", from: "8599998" }), "2026-12-14");
      expect(day.origin.id).toBe("8503000");
      expect(loadTravelDay).toHaveBeenCalledWith({}, 3, "8503000", "2026-12-15");
    });

    it("reads the stop names once a day, however many numbers are asked for", async () => {
      for (const from of ["8599990", "8599991", "8599992", "8500999"]) {
        await searchDay(parseTourSearch({ activity: "ski-tour", from }), "2026-12-14");
      }
      expect(loadStopNames).toHaveBeenCalledTimes(1);
      await searchDay(parseTourSearch({ activity: "ski-tour", from: "8599993" }), "2026-12-15");
      expect(loadStopNames).toHaveBeenCalledTimes(2);
    });
  });

  it("suggests stations from the day's stop names, read once for every query", async () => {
    expect(await findStations("dah", "2026-12-14")).toEqual([{ id: "8500999", name: "Daheim" }]);
    expect(await findStations("nirg", "2026-12-14")).toEqual([{ id: "8599999", name: "Nirgends" }]);
    expect(await findStations("x", "2026-12-14")).toEqual([]);
    expect(loadStopNames).toHaveBeenCalledTimes(1);
  });

  it("lists the tours without travel for a date the nightly run doesn't cover", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2027-02-01" }), "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(loadTravelDay).not.toHaveBeenCalled();
    expect(day.results.tours.map((tour) => tour.travel)).toEqual([null]);
  });

  it("works before the first nightly run", async () => {
    setVersions({ travel: null });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(day.withTravel).toBe(false);
    expect(day.travelDates).toBeNull();
  });

  it("answers a repeated search from memory, without loading again", async () => {
    await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    const again = await searchDay(parseTourSearch({ activity: "ski-tour", "ascent-max": "1500" }), "2026-12-14");
    expect(again.results.total).toBe(1);
    expect(loadTours).toHaveBeenCalledTimes(1);
    expect(loadTravelDay).toHaveBeenCalledTimes(1);
    expect(liveVersions).toHaveBeenCalledTimes(1);
  });

  describe("when the data cache still has older versions", () => {
    const older = { ...META, version: 2 };
    const cachedMinutesAgo = (minutes: number) => {
      vi.useFakeTimers({ now: new Date("2026-12-14T08:00:00Z") });
      cachedVersions.entry = { readAt: Date.now() - minutes * 60_000, versions: { ...versions, travel: older } };
    };
    const usedVersion = () => vi.mocked(loadTravelDay).mock.calls[0]?.[1];

    it("uses them for a few minutes, without asking the database", async () => {
      cachedMinutesAgo(9);
      await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
      expect(usedVersion()).toBe(2);
      expect(liveVersions).not.toHaveBeenCalled();
    });

    it("reads the live ones for the first visitor after a quiet night", async () => {
      cachedMinutesAgo(8 * 60);
      await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
      expect(usedVersion()).toBe(3);
    });

    it("uses them, however old, while the database is down", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      cachedMinutesAgo(8 * 60);
      vi.mocked(liveVersions).mockRejectedValue(new Error("connection refused"));
      await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
      expect(usedVersion()).toBe(2);
      expect(log).toHaveBeenCalledOnce();
      log.mockRestore();
    });
  });

  it("loads again once a minute has passed and the versions changed", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-14T08:00:00Z") });
    await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    setVersions({ tours: "2026-12-21T03:00:00.000Z", travel: { ...META, version: 4 } });

    vi.advanceTimersByTime(30_000);
    await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(loadTours).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_000);
    await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(loadTours).toHaveBeenCalledTimes(2);
    expect(loadTravelDay).toHaveBeenLastCalledWith({}, 4, "8503000", "2026-12-15");
  });

  it("tries again after a failed load instead of keeping the failure", async () => {
    vi.mocked(loadTours).mockRejectedValueOnce(new Error("connection lost"));
    await expect(searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).rejects.toThrow("connection lost");
    const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(day.results.total).toBe(1);
  });

  it("adds the day's forecast at each weather point, for the activity's window", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(loadWeatherDay).toHaveBeenCalledWith({}, 7, "2026-12-15", "8-12-16");
    const weather = day.results.tours[0]?.weather;
    expect(weather?.asOf).toBe("2026-12-14T04:40:00.000Z");
    expect(weather?.method).toBe("calculated");
    expect(weather?.value.points[0]?.forecastPage).toEqual({ place: "andermatt/6490", locality: "Andermatt" });
    expect(weather?.value.points.map((point) => [point.kind, point.name, point.day.snowDepthCm])).toEqual([
      ["access-point", "Gruebe", 60],
      ["summit", "Gipfel", 60],
    ]);
    expect(weather?.value.points[0]?.day.halves[1]).toEqual({
      code: 3,
      rainMmH: 0,
      gustKmh: 25,
      windChillC: -8,
      // A row stored before the warmest hour and the lightning potential: unknown.
      maxTempC: null,
      maxLpi: null,
    });
    expect([weather?.value.weather.rating, weather?.value.conditions?.rating]).toEqual(["good", "good"]);
  });

  it("hides tours below the minimum weather, by default Gut", async () => {
    vi.mocked(loadWeatherDay).mockResolvedValue({ "10": PACKED, "11": [95, 30, 80, -20, 3, 0, 25, -8, 60, 12] });
    expect((await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14")).results.total).toBe(0);
    const any = await searchDay(parseTourSearch({ activity: "ski-tour", weather: "any" }), "2026-12-14");
    expect(any.results.tours[0]?.weather?.value.weather.rating).toBe("poor");
  });

  it("has no forecast for a day after the last one", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2026-12-20" }), "2026-12-14");
    expect(loadWeatherDay).not.toHaveBeenCalled();
    expect(day.results.tours[0]?.weather).toBeNull();
  });

  it("adds the day's avalanche danger at each point and rates the conditions with it", async () => {
    setVersions({ avalanche: AVALANCHE_META });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", conditions: "any" }), "2026-12-14");
    expect(loadAvalancheDay).toHaveBeenCalledWith({}, 2, "2026-12-15");
    const weather = day.results.tours[0]?.weather?.value;
    expect(weather?.points.map((point) => point.danger?.level)).toEqual([3, 3]);
    expect(weather?.conditions?.rating).toBe("poor");
    expect(weather?.avalanche).toMatchObject({ asOf: "2026-12-14T16:00:00Z", value: [{ id: "2224" }] });
  });

  it("adds the latest measured snow, whichever day has a forecast, without changing the rating", async () => {
    setVersions({ snow: { version: 4, computedAt: "2026-12-14T07:15:00.000Z" } });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2026-12-17" }), "2026-12-14");
    expect(loadMeasuredSnow).toHaveBeenCalledWith({}, 4);
    const weather = day.results.tours[0]?.weather?.value;
    expect(weather?.points.map(({ stations }) => stations.map(({ value }) => value.depthCm))).toEqual([[25], []]);
    // 25 cm measured, 60 cm forecast: the forecast is rated.
    expect(weather?.conditions?.rating).toBe("good");
  });

  it("reads no measured snow for a day without a forecast", async () => {
    setVersions({ snow: { version: 4, computedAt: "2026-12-14T07:15:00.000Z" } });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2026-12-20" }), "2026-12-14");
    expect(loadMeasuredSnow).not.toHaveBeenCalled();
    expect(day.withWeather).toBe(false);
  });

  it("adds the tour's last reports and marks those of the 14 days before today, whichever day is searched", async () => {
    setVersions({ reports: { version: 2, computedAt: "2026-12-14T05:00:00.000Z" } });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2026-12-20" }), "2026-12-14");
    expect(loadRecentReports).toHaveBeenCalledWith({}, 2);
    const reports = day.results.tours[0]?.reports;
    expect(reports).toMatchObject({
      source: { name: "Camptocamp", url: TOUR.sources[0].url },
      license: { name: "CC BY-NC-ND 3.0" },
      asOf: "2026-12-14T05:00:00.000Z",
      method: "stated",
    });
    expect(reports?.value).toEqual([
      {
        id: 5,
        url: "https://www.camptocamp.org/outings/5",
        date: "2026-12-11",
        grade: null,
        rating: "good",
      },
      expect.objectContaining({ id: 6, date: "2026-11-23" }),
    ]);
  });

  it("lists only tours with a recent report when asked", async () => {
    setVersions({ reports: { version: 2, computedAt: "2026-12-14T05:00:00.000Z" } });
    const search = parseTourSearch({ activity: "ski-tour", reports: "recent" });
    expect((await searchDay(search, "2026-12-14")).results.total).toBe(1);
    // Three weeks later both reports are too old.
    expect((await searchDay(search, "2027-01-04")).results.total).toBe(0);
    expect((await searchDay(parseTourSearch({ activity: "ski-tour" }), "2027-01-04")).results.total).toBe(1);
  });

  it("ignores the reports filter before the first reports run", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", reports: "recent" }), "2026-12-14");
    expect(day.results.total).toBe(1);
  });

  it("has no reports before the first reports run", async () => {
    const day = await searchDay(parseTourSearch({ activity: "ski-tour" }), "2026-12-14");
    expect(loadRecentReports).not.toHaveBeenCalled();
    expect(day.results.tours[0]?.reports).toBeNull();
  });

  it("has no avalanche danger for a day without a bulletin", async () => {
    setVersions({ avalanche: AVALANCHE_META });
    const day = await searchDay(parseTourSearch({ activity: "ski-tour", date: "2026-12-16" }), "2026-12-14");
    expect(loadAvalancheDay).not.toHaveBeenCalled();
    expect(day.results.tours[0]?.weather?.value.avalanche).toBeNull();
  });
});
