import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import type { AvalancheDay, DangerLevel } from "../avalanche/bulletin";
import { gradeGroups } from "../grades";
import { ACTIVITY_SLUG, GRADE_SCALE, parseTourSearch } from "../tour-search";
import { tourTravel, type TravelDay } from "../travel/tour-day";
import type { PointDay } from "../weather/day";
import { countNamed, filterTours, tourMarkers, tourSummary, tourTrip, tourWaypoints, type DayData } from "./filter";
import type { Tour } from "./loaded";
import type { TourActivity } from "./tour";
import { packTours, unpackTours } from "./pack";

type End = Tour["accessPoints"][number];

const WS =
  gradeGroups(GRADE_SCALE.skitouring)
    .find(({ label }) => label === "WS")
    ?.ranks.at(1) ?? 0;
const POSITION = { lon: 8.02, lat: 46.5 };
let id = 0;
const end = (name: string, change: Partial<End> = {}): End => ({
  id: ++id,
  name,
  elevationM: 1000,
  position: POSITION,
  forecastPage: null,
  stops: [{ id: name, name }],
  kind: "stop",
  stopIsThere: true,
  remote: null,
  ...change,
});
const remote = (name: string, kind: End["kind"]) =>
  end(name, { stops: [], kind, stopIsThere: false, remote: { untimed: null } });
const tour = (title: string, change: Partial<Tour> = {}): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
  lang: "de",
  titles: null,
  sources: [
    { source: "camptocamp", url: "https://www.camptocamp.org/routes/1", fetchedAt: "2026-12-14T03:00:00.000Z" },
  ],
  alsoAt: [],
  routeType: "round-trip",
  oneWay: false,
  grade: { label: "WS", original: "WS", rank: WS },
  ascentM: 1000,
  descentM: 1000,
  distanceKm: null,
  highestPointM: 2500,
  climbFrom: null,
  aspects: [],
  skiStyles: [],
  waypointOrder: null,
  accessPoints: [end("Dorf")],
  hasLine: true,
  variants: [],
  approachUrl: null,
  points: [],
  ...change,
});
const oneWay = { routeType: "traverse", oneWay: true } as const;

const TOURS = [
  tour("Rundtour"),
  tour("Täschhütte ab Täsch", { descentM: null }),
  tour("Jungfraujoch – Konkordiahütte", {
    ...oneWay,
    accessPoints: [end("Jungfraujoch"), remote("Konkordiahütte", "hut")],
    ascentM: 150,
    descentM: 740,
  }),
  tour("Kronberg ab Schwägalp", { ...oneWay, accessPoints: [end("Schwägalp")] }),
  tour("Abfahrt vom Gipfel", { ...oneWay, accessPoints: [remote("Gipfel", "summit"), end("Tal")], ascentM: null }),
  tour("Ab Parkplatz", { accessPoints: [remote("Parkplatz", null)] }),
  tour("Start unbekannt", { accessPoints: [], grade: null }),
  tour("Ende unbekannt", { routeType: "traverse", accessPoints: [end("Dorf 2")] }),
];

const NO_DATA: DayData = {
  travel: null,
  weather: null,
  avalanche: null,
  snow: null,
  reports: null,
  closures: null,
  firing: null,
  links: null,
};
const ALL = { activity: "ski-tour", connection: "any", weather: "any", conditions: "any" };
const search = (params: Record<string, string | string[]>, data = NO_DATA) =>
  filterTours(
    TOURS,
    parseTourSearch({ activity: "ski-tour", weather: "any", conditions: "any", sort: "name", ...params }),
    data,
  );
const titles = (params: Record<string, string | string[]>, data = NO_DATA) =>
  search(params, data).tours.map((found) => found.title);

describe("filterTours by stops and connection", () => {
  const journey = (departure: number, arrival: number) => [{ departure, arrival }];
  const travel: TravelDay = {
    date: "2026-12-15",
    out: new Map([
      ["Dorf", journey(360, 540)],
      ["Jungfraujoch", journey(360, 600)],
    ]),
    back: new Map([["Dorf", journey(900, 1000)]]),
  };
  const data = { ...NO_DATA, travel };
  const notRunning = { ...data, travel: { ...travel, back: new Map() } };

  it("lists tours with a stop at the start and the end by default", () => {
    expect(titles({})).toEqual(["Rundtour", "Täschhütte ab Täsch"]);
  });

  it("lists the others once tours without a connection are asked for", () => {
    expect(titles({ connection: "any" })).toHaveLength(TOURS.length);
    expect(titles({ connection: "any" }, notRunning)).toHaveLength(TOURS.length);
  });

  it("hides a tour without a connection that day", () => {
    expect(titles({}, data)).toContain("Rundtour");
    expect(titles({}, notRunning)).toEqual([]);
  });

  it("has the way there and back each on its own, with the stop, when only the connection is missing", () => {
    const rundtour = TOURS.find(({ title }) => title === "Rundtour");
    const [start] = rundtour?.accessPoints ?? [];
    const stop = { id: "Dorf", name: "Dorf" };
    expect(rundtour && tourTrip(rundtour, { date: "2026-12-15", data: notRunning }, null)).toMatchObject({
      out: { placeId: start?.id, travel: { stop, leg: { arrival: 540 } } },
      back: { placeId: start?.id, travel: null, stop, date: "2026-12-15" },
    });
  });

  it("has sunrise where it starts and sunset where it ends, on any day, unless the place isn't known", () => {
    const east = end("Ost", { position: { lon: 10.4, lat: 46.6 } });
    const west = end("West", { position: { lon: 6.1, lat: 46.2 } });
    const sun = (accessPoints: End[]) => {
      const { out, back } = tourTrip(
        tour("Route", { ...oneWay, accessPoints }),
        { date: "2027-02-01", data: NO_DATA },
        null,
      );
      return [out.sun?.value, back.sun?.value];
    };
    const [rise, set] = sun([east, west]);
    const [riseWest, setEast] = sun([west, east]);
    // 4.3° farther east, the sun is about 17 minutes earlier.
    expect((riseWest ?? 0) - (rise ?? 0)).toBeGreaterThan(12);
    expect((set ?? 0) - (setEast ?? 0)).toBeGreaterThan(12);
    expect(sun([east])).toEqual([rise, undefined]);
  });

  it("has the way home from a stop on the way, in the same hours as from the end", () => {
    const stop = { id: "Pass", name: "Pass" };
    const point = { ...end("Pass"), kind: "pass" as const };
    const found = tour("Route", { points: [point] });
    const home = (departure: number) => {
      const day = { ...travel, back: new Map([["Pass", journey(departure, departure + 100)]]) };
      const places = tourWaypoints(found, { ...NO_DATA, travel: day }, { [point.id]: stop });
      return places.find(({ id }) => id === point.id)?.home;
    };
    expect(home(900)).toEqual({ stop, leg: { departure: 900, arrival: 1000 }, others: 0 });
    expect(home(700)).toBeNull();
  });

  it("puts the tour's own travel at the places it goes to and from", () => {
    const [bus, train, between] = [end("Bus"), end("Bahn"), end("Dazwischen")];
    const at = { ...travel, out: new Map([["Bahn", journey(360, 540)]]), back: new Map([["Bus", journey(900, 1000)]]) };
    const placed = (change: Partial<Tour>, day: TravelDay) => {
      const found = tour("Route", change);
      const own = tourTravel(found, day, ACTIVITY_PROFILES.skitouring.travel);
      const trip = own && tourTrip(found, { date: day.date, data: { ...NO_DATA, travel: day } }, own);
      return trip && [trip.out.placeId, trip.back.placeId];
    };
    // Its direction isn't known, so the journeys decide.
    expect(placed({ routeType: "traverse", accessPoints: [bus, train] }, at)).toEqual([train.id, bus.id]);
    expect(placed({ ...oneWay, accessPoints: [train, between, bus] }, at)).toEqual([train.id, bus.id]);
    // A round trip that can start at two places uses the one with both.
    const both = { ...at, back: new Map([["Bahn", journey(900, 1000)]]) };
    expect(placed({ accessPoints: [bus, train] }, both)).toEqual([train.id, train.id]);
  });

  it("limits only a known travel time", () => {
    expect(titles({ "travel-max": "3" }, data)).toEqual([]);
    // There is a journey to the Jungfraujoch, but none back from the hut.
    expect(titles({ connection: "any", "travel-max": "3" }, data)).toContain("Jungfraujoch – Konkordiahütte");
    expect(titles({ connection: "any", "travel-max": "3" }, data)).toContain("Ab Parkplatz");
  });
});

describe("filterTours by text", () => {
  const stage = tour("Route 7", { routeType: "traverse", accessPoints: [end("Dorf"), end("Grünsee")] });
  const tours = [tour("Stockhorn: Über d'Alp"), tour("Crête du Moléson"), stage];
  const found = (q: string) =>
    filterTours(tours, parseTourSearch({ ...ALL, q }), NO_DATA)
      .tours.map(({ title }) => title)
      .sort();

  it("finds every word anywhere in the title, whatever its case, accents and order", () => {
    expect(found("HORN")).toEqual(["Stockhorn: Über d'Alp"]);
    expect(found("moleson crete")).toEqual(["Crête du Moléson"]);
    expect(found("alp, uber")).toEqual(["Stockhorn: Über d'Alp"]);
    expect(found("stockhorn moleson")).toEqual([]);
    expect(found(" ")).toHaveLength(3);
  });

  it("finds the title as shown and as its source lists it", () => {
    const shown = tour("Matterhorn: Hörnligrat", { shown: { title: "Cervin: Arête du Hörnli", lang: "fr" } });
    for (const q of ["matterhorn", "arête"]) {
      const { tours } = filterTours([shown], parseTourSearch({ ...ALL, q }), NO_DATA);
      expect(tours).toMatchObject([{ title: "Cervin: Arête du Hörnli", lang: "fr" }]);
    }
  });

  it("finds the target's name too", () => {
    expect(found("grunsee")).toEqual(["Route 7"]);
    expect(found("dorf")).toEqual([]);
  });
});

describe("filterTours by name beyond the filters", () => {
  const DATE = "2026-12-15";
  const journey = (departure: number, arrival: number) => [{ departure, arrival }];
  // Three hours there, two back.
  const travel: TravelDay = {
    date: DATE,
    out: new Map([["Dorf", journey(360, 540)]]),
    back: new Map([["Dorf", journey(900, 1020)]]),
  };
  const day: DayData = { ...NO_DATA, travel, weather: { asOf: DATE, points: new Map() } };
  const horn = (name: string, change: Partial<Tour> = {}) => tour(`Horn ${name}`, change);
  const find = (tours: Tour[], params: Record<string, string | string[]>, data = NO_DATA, withLeftOut = true) =>
    filterTours(
      tours,
      parseTourSearch({ activity: "ski-tour", weather: "any", conditions: "any", sort: "name", ...params }),
      data,
      {
        withLeftOut,
      },
    );
  const reasons = (params: Record<string, string>, change: Partial<Tour> = {}, data = NO_DATA) =>
    find([horn("A", change)], { q: "horn", ...params }, data).tours[0]?.leftOutBy;

  it("says which filter leaves a tour out", () => {
    expect(reasons({})).toEqual([]);
    expect(reasons({}, { accessPoints: [] })).toEqual(["connection"]);
    expect(reasons({ "grade-min": "1", "grade-max": "1" })).toEqual(["grade"]);
    expect(reasons({ "ascent-max": "500" })).toEqual(["ascent"]);
    expect(reasons({ "descent-max": "500" })).toEqual(["descent"]);
    expect(reasons({ "travel-max": "4" }, {}, day)).toEqual(["travel"]);
    expect(reasons({}, { accessPoints: [end("Weiler")] }, day)).toEqual(["connection"]);
    expect(reasons({ weather: "good", conditions: "good" }, {}, day)).toEqual(["weather", "conditions"]);
    const reports = { data: { reports: {}, tours: {} }, asOf: DATE, today: DATE };
    expect(reasons({ reports: "recent" }, {}, { ...NO_DATA, reports })).toEqual(["reports"]);
  });

  it("leaves out tours of another length, and those without one once a length is chosen", () => {
    const hike = (title: string, distanceKm: number | null) => horn(title, { activity: "hiking", distanceKm });
    const hikes = [hike("A", 8), hike("B", 14.5), hike("C", null)];
    const titles = (params: Record<string, string>) =>
      find(hikes, { activity: "hike", ...params }).tours.map(({ title }) => title);
    expect(titles({ sort: "distance", order: "desc" })).toEqual(["Horn B", "Horn A", "Horn C"]);
    expect(titles({ "distance-min": "10" })).toEqual(["Horn B"]);
    expect(titles({ "distance-max": "10" })).toEqual(["Horn A"]);
    expect(find([hike("C", null)], { activity: "hike", q: "horn", "distance-min": "10" }).tours[0]?.leftOutBy).toEqual([
      "distance",
    ]);
  });

  it("lists only the trails groomed for the style chosen, none whose style isn't known", () => {
    const trail = (title: string, skiStyles: Tour["skiStyles"]) =>
      horn(title, { activity: "cross_country_skiing", skiStyles });
    const trails = [trail("A", ["classic", "skating"]), trail("B", ["classic"]), trail("C", [])];
    const found = (params: Record<string, string>) => find(trails, { activity: "cross-country-ski", ...params }).tours;
    expect(found({}).map(({ title }) => title)).toEqual(["Horn A", "Horn B", "Horn C"]);
    expect(found({ style: "classic" }).map(({ title }) => title)).toEqual(["Horn A", "Horn B"]);
    expect(found({ style: "skating" }).map(({ title }) => title)).toEqual(["Horn A"]);
    expect(found({ style: "skating", q: "horn b" })[0]?.leftOutBy).toEqual(["skiStyle"]);
    expect(found({})[0]?.skiStyles).toMatchObject({
      value: ["classic", "skating"],
      source: { name: "Schweiz Tourismus (MySwitzerland)" },
      method: "stated",
    });
  });

  it("lists only barrier-free hikes of the levels chosen, with their filter", () => {
    const hike = (title: string, original: string | null) =>
      horn(title, { activity: "hiking", grade: original === null ? null : { label: "T1", original, rank: 1 } });
    const hikes = [
      hike("A", "handicap-easy"),
      hike("B", "handicap-medium"),
      hike("C", "handicap-difficult"),
      hike("D", "easy"),
      hike("E", null),
    ];
    const titles = (params: Record<string, string>) =>
      find(hikes, { activity: "hike", ...params }).tours.map(({ title }) => title);
    expect(titles({})).toHaveLength(5);
    expect(titles({ "barrier-free": "only" })).toEqual([hikes[0], hikes[1], hikes[2]].map((tour) => tour?.title));
    expect(titles({ "barrier-free": "only", "barrier-free-min": "2", "barrier-free-max": "2" })).toEqual([
      hikes[1]?.title,
    ]);
    const missed = find([hike("D", "easy")], { activity: "hike", q: "horn", "barrier-free": "only" });
    expect(missed.tours[0]?.leftOutBy).toEqual(["barrierFree"]);
  });

  it("names every filter that does, not only the first", () => {
    expect(reasons({ "ascent-max": "500", "travel-max": "4" }, {}, day)).toEqual(["travel", "ascent"]);
  });

  it("lists the tours that fit first, both groups in the chosen order, over all pages", () => {
    const tours = Array.from({ length: 25 }, (_, i) =>
      horn(String(i).padStart(2, "0"), { ascentM: i % 2 === 0 ? 1500 : 800 }),
    );
    const params = { q: "horn", "ascent-max": "1000" };
    const [first, second] = [find(tours, params), find(tours, { ...params, page: "2" })];
    expect(first).toMatchObject({ total: 25, pages: 2 });
    const numbers = [...first.tours, ...second.tours].map(({ title }) => Number(title.slice(-2)));
    const odd = numbers.filter((n) => n % 2 === 1);
    expect(numbers).toEqual([...odd.toSorted((a, b) => a - b), ...numbers.filter((n) => n % 2 === 0)]);
    expect(numbers.slice(12)).toEqual(numbers.slice(12).toSorted((a, b) => a - b));
  });

  it("lists favorites first, among those that fit and among the others", () => {
    const tours = [horn("A"), horn("B"), horn("C", { ascentM: 1500 }), horn("D", { ascentM: 1500 })];
    const favorites = new Set([tours[1], tours[3]].flatMap((favorite) => favorite?.id ?? []));
    const search = parseTourSearch({
      weather: "any",
      conditions: "any",
      sort: "name",
      q: "horn",
      "ascent-max": "1000",
    });
    const found = filterTours(tours, search, NO_DATA, { withLeftOut: true, favorites });
    expect(found.tours.map(({ title }) => title)).toEqual(["Horn B", "Horn A", "Horn D", "Horn C"]);
  });

  it("leaves out hidden tours and names them, but still finds them by name", () => {
    const tours = [horn("A"), horn("B"), horn("C"), tour("Spitz")];
    const hidden = new Set([tours[1], tours[0]].flatMap((marked) => marked?.id ?? []));
    const search = (q: string) => parseTourSearch({ weather: "any", conditions: "any", sort: "name", q });
    const options = { withLeftOut: true, hidden };
    const found = filterTours(tours, search(""), NO_DATA, options);
    expect(found.tours.map(({ title }) => title)).toEqual(["Horn C", "Spitz"]);
    expect(found).toMatchObject({ total: 2, available: 2, hidden: [{ title: "Horn A" }, { title: "Horn B" }] });
    expect(tourMarkers(tours, search(""), NO_DATA, { hidden }).map(({ title }) => title)).toEqual(["Horn C", "Spitz"]);

    const named = filterTours(tours, search("horn"), NO_DATA, options).tours;
    expect(named.map(({ title, leftOutBy }) => [title, ...leftOutBy])).toEqual([
      ["Horn C"],
      ["Horn A", "hidden"],
      ["Horn B", "hidden"],
    ]);
  });

  it("leaves them out without a name, for punctuation alone, and where they aren't asked for", () => {
    const tours = [horn("A"), horn("B", { ascentM: 1500 }), tour("Spitz", { ascentM: 1500 })];
    const found = (q: string, withLeftOut = true) =>
      find(tours, { q, "ascent-max": "1000" }, NO_DATA, withLeftOut).tours.map(({ title }) => title);
    expect(found("horn")).toEqual(["Horn A", "Horn B"]);
    expect(found("horn", false)).toEqual(["Horn A"]);
    expect(found("")).toEqual(["Horn A"]);
    expect(found("–")).toEqual(["Horn A"]);
  });

  it("marks them on the map, and counts names whatever the filters say", () => {
    const tours = [horn("A"), horn("B", { ascentM: 1500 }), tour("Spitz")];
    const fits = (params: Record<string, string>) =>
      tourMarkers(
        tours,
        parseTourSearch({ activity: "ski-tour", weather: "any", conditions: "any", ...params }),
        NO_DATA,
      ).map((marker) => marker.fits);
    expect(fits({ q: "horn", "ascent-max": "1000" })).toEqual([true, false]);
    expect(fits({ "ascent-max": "1000" })).toEqual([true, true]);
    expect(countNamed(tours, "HORN")).toBe(2);
  });
});

describe("filterTours by values that can be missing", () => {
  it("shows a tour without an ascent or descent only while the range is open", () => {
    expect(titles(ALL)).toContain("Abfahrt vom Gipfel");
    expect(titles({ ...ALL, "ascent-max": "2000" })).not.toContain("Abfahrt vom Gipfel");
    const tours = [
      tour("Mit", { descentM: 800 }),
      tour("Ohne", { descentM: null }),
      tour("Zu viel", { descentM: 1500 }),
    ];
    const found = filterTours(tours, parseTourSearch({ ...ALL, "descent-max": "1000" }), NO_DATA).tours;
    expect(found.map(({ title }) => title)).toEqual(["Mit"]);
  });

  it("shows a tour without a grade only while the range is open, the others from the easiest to the hardest chosen", () => {
    expect(titles(ALL)).toContain("Start unbekannt");
    // All others are WS, the second.
    expect(titles({ ...ALL, "grade-min": "2", "grade-max": "2" })).toHaveLength(TOURS.length - 1);
    expect(titles({ ...ALL, "grade-max": "2" })).not.toContain("Start unbekannt");
    expect(titles({ ...ALL, "grade-max": "1" })).toEqual([]);
    expect(titles({ ...ALL, "grade-min": "3" })).toEqual([]);
  });

  it("shows tours without a rating only with any rating", () => {
    const noForecast = { ...NO_DATA, weather: { asOf: "2026-12-14T03:00:00Z", points: new Map() } };
    expect(titles({ ...ALL, weather: "fair" }, noForecast)).toEqual([]);
    expect(titles({ ...ALL, conditions: "fair" }, noForecast)).toEqual([]);
    expect(titles(ALL, noForecast)).toHaveLength(TOURS.length);
  });

  it("sorts cross-country trails by their snow instead of rated conditions, the most first", () => {
    const half = { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 };
    const day: Omit<PointDay, "snowDepthCm"> = {
      halves: [half, half],
      freshSnowCm: 0,
      rainBeforeMm: 0,
      rainEarlierMm: 0,
      iceDays: null,
    };
    const depths = { "A wenig": 3, "B ohne": null, "C viel": 60 };
    const ends = Object.keys(depths).map((name) => end(name));
    const trails = ends.map((place) =>
      tour(place.name, { activity: "cross_country_skiing", accessPoints: [place], grade: null }),
    );
    const points = new Map(
      Object.values(depths).map((snowDepthCm, i): [number, PointDay] => [ends[i]?.id ?? 0, { ...day, snowDepthCm }]),
    );
    const sorted = (order: string) =>
      filterTours(trails, parseTourSearch({ activity: "cross-country-ski", sort: "conditions", order }), {
        ...NO_DATA,
        weather: { asOf: "2026-12-14T03:00:00Z", points },
      }).tours.map(({ title }) => title);
    expect(sorted("asc")).toEqual(["C viel", "A wenig", "B ohne"]);
    expect(sorted("desc")).toEqual(["A wenig", "C viel", "B ohne"]);
  });

  it("keeps winter hiking trails without an avalanche bulletin, as they have nothing else to rate", () => {
    const half = { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 };
    const day: PointDay = {
      halves: [half, half],
      snowDepthCm: 20,
      freshSnowCm: 0,
      rainBeforeMm: 0,
      rainEarlierMm: 0,
      iceDays: null,
    };
    const ends = [end("Dorf")];
    const [place] = ends;
    const points = new Map(place ? [[place.id, day]] : []);
    const avalanche = (level: DangerLevel): AvalancheDay => ({
      publishedAt: "2026-12-14T07:00:00Z",
      regions: { "2224": { name: "Region", level, subdivision: null, problems: [] } },
      nodeRegions: place ? { [place.id]: "2224" } : {},
    });
    const found = (activity: TourActivity, bulletin: AvalancheDay | null, params: Record<string, string> = {}) =>
      filterTours(
        [tour("Weg", { activity, accessPoints: ends, grade: null })],
        parseTourSearch({ activity: ACTIVITY_SLUG[activity], ...params }),
        { ...NO_DATA, weather: { asOf: "2026-12-14T03:00:00Z", points }, avalanche: bulletin },
      ).total;
    expect(found("winter_hiking", null)).toBe(1);
    // A bulletin that has no level there.
    expect(found("winter_hiking", { ...avalanche(2), nodeRegions: {} })).toBe(1);
    expect(found("winter_hiking", avalanche(2))).toBe(1);
    expect(found("winter_hiking", avalanche(3))).toBe(0);
    // A cross-country trail is never rated, whatever the danger.
    expect(found("cross_country_skiing", null)).toBe(1);
    expect(found("cross_country_skiing", avalanche(4))).toBe(1);
    // The others rate the snow too: 20 cm are fair.
    expect(found("snowshoeing", null)).toBe(0);
    expect(found("snowshoeing", null, { conditions: "fair" })).toBe(1);
  });
});

describe("a tour's forecast", () => {
  const start = end("Dorf");
  const summit = tour("Gipfel", { accessPoints: [start] });
  const half = { code: 0, rainMmH: 0, gustKmh: 10, windChillC: 0, maxTempC: 0, maxLpi: 0 };
  const day: PointDay = {
    halves: [half, half],
    snowDepthCm: 20,
    freshSnowCm: 0,
    rainBeforeMm: 0,
    rainEarlierMm: 0,
    iceDays: null,
  };
  const forecast = (points: ReadonlyMap<number, PointDay>) =>
    filterTours([summit], parseTourSearch(ALL), { ...NO_DATA, weather: { asOf: "2026-12-14T03:00:00Z", points } })
      .tours[0]?.weather;

  it("is worked out once while the data stays the same, and again with other data", () => {
    const points = new Map([[start.id, day]]);
    const first = forecast(points);
    expect(first?.value.points[0]?.day.snowDepthCm).toBe(20);
    expect(forecast(points)).toBe(first);
    expect(forecast(new Map([[start.id, { ...day, snowDepthCm: 80 }]]))?.value.points[0]?.day.snowDepthCm).toBe(80);
  });
});

describe("a tour's variants", () => {
  it("are the tours that link each other", () => {
    const summit = { ...end("Gipfel", { kind: null }), kind: "summit" as const };
    const ways = ["Von Norden", "Von Süden"].map((way) => tour(`Gipfel: ${way}`, { points: [summit] }));
    const tours = [...TOURS, ...ways];
    const search = parseTourSearch(ALL);
    const shown = ways.map(({ id }) => tourSummary(tours, id, search, NO_DATA));
    expect(shown.map((found) => found?.moreRoutes.map(({ title }) => title))).toEqual([["Von Süden"], ["Von Norden"]]);
  });

  it.each([
    { activity: "skitouring", kind: "summit" },
    { activity: "rock_climbing", kind: "crag" },
  ] as const)("lists the variants from the easiest, whichever is chosen: $activity", ({ activity, kind }) => {
    const variant = (name: string, rank: number | null, lon: number) =>
      tour(`Ziel: ${name}`, {
        activity,
        accessPoints: [end(name, { position: { lat: 46.5, lon } })],
        points: [{ ...end("Ziel", { kind: null }), kind }],
        grade: rank === null ? null : { label: name, original: name, rank },
      });
    const variants = [
      variant("Mittel, im Osten", 10, 8.9),
      variant("Ohne Grad", null, 8.1),
      variant("Schwer", 16, 8.2),
      variant("Mittel, im Westen", 10, 8.3),
      variant("Leicht", 8, 9),
    ];
    const search = parseTourSearch({ ...ALL, activity: ACTIVITY_SLUG[activity], sort: "name" });
    const inOrder = ["Leicht", "Mittel, im Westen", "Mittel, im Osten", "Schwer", "Ohne Grad"];
    for (const { id, title } of variants) {
      const shown = tourSummary(variants, id, search, NO_DATA);
      expect(shown?.moreRoutes.map((route) => route.title)).toEqual(
        inOrder.filter((name) => title !== `Ziel: ${name}`),
      );
      expect(shown?.group).toEqual(inOrder.map((name) => variants.find((one) => one.title === `Ziel: ${name}`)?.id));
    }
  });

  it("links tours that share most of the way, without the target only where it is the same", () => {
    const tours = [
      tour("Gipfel: Ab Bergstation", { id: 901, variants: [902, 903] }),
      tour("Gipfel: Ab Tal", { id: 902, variants: [901] }),
      tour("Höhenweg, Etappe 2: Tal – Gipfel", { id: 903, variants: [901] }),
      tour("Allein", { id: 904 }),
    ];
    const search = parseTourSearch(ALL);
    const found = tours.map(({ id }) => tourSummary(tours, id, search, NO_DATA));
    expect(found.map((shown) => [shown?.id, shown?.moreRoutes.map(({ title }) => title)])).toEqual([
      [901, ["Ab Tal", "Höhenweg, Etappe 2: Tal – Gipfel"]],
      [902, ["Ab Bergstation"]],
      [903, ["Gipfel: Ab Bergstation"]],
      [904, []],
    ]);
  });
});

it("doesn't link the tour's own page as a similar tour", () => {
  const url = "https://schweizmobil.ch/de/mountainbikeland/route-490";
  const link = {
    source: "mountainbikeland" as const,
    fetchedAt: "2026-12-14T03:00:00.000Z",
    lang: "de",
    titles: null,
  };
  const alsoAt = [
    { ...link, url, id: 1, title: "Montfort Bike" },
    { ...link, url: `${url}1`, id: 2, title: "Andere Route" },
  ];
  const montfort = tour("Montfort Bike", { sources: [{ ...link, url }], alsoAt });
  const [found] = filterTours([montfort], parseTourSearch(ALL), NO_DATA).tours;
  expect(found?.similar.map((page) => page.url)).toEqual([`${url}1`]);
});

it("names the other sources' pages", () => {
  const link = { source: "camptocamp" as const, fetchedAt: "2026-12-14T03:00:00.000Z", lang: "fr", titles: null };
  const alsoAt = [
    { ...link, url: "https://www.camptocamp.org/routes/2", id: 2, title: "Même" },
    { ...link, url: "https://www.camptocamp.org/routes/3", id: 3, title: "Sans cotation" },
  ];
  const [found] = filterTours([tour("Tour", { alsoAt })], parseTourSearch(ALL), NO_DATA).tours;
  expect(found?.similar).toMatchObject([
    { site: "Camptocamp", title: "Même" },
    { site: "Camptocamp", title: "Sans cotation" },
  ]);
  expect(search(ALL).tours.every(({ similar }) => similar.length === 0)).toBe(true);
});

describe("what a summary says of the ends", () => {
  const byTitle = new Map(search(ALL).tours.map((found) => [found.title, found]));

  it("leaves out a place without a stop that a traverse only passes", () => {
    const accessPoints = [end("Dorf"), end("Alp"), end("Grünsee")].map((place, i) => ({
      ...place,
      id: i + 1,
      ...(i === 1 ? { stops: [], remote: { untimed: null } } : {}),
    }));
    const passing = tour("Über die Alp", { routeType: "traverse", waypointOrder: [1, 2, 3], accessPoints });
    expect(filterTours([passing], parseTourSearch(ALL), NO_DATA).tours[0]?.remoteEnds).toEqual([]);
  });

  it("names the ends without a stop, and says what isn't known", () => {
    expect(byTitle.get("Jungfraujoch – Konkordiahütte")).toMatchObject({
      remoteEnds: [{ name: "Konkordiahütte", untimed: null, website: null }],
      unknownEnd: null,
    });
    expect(byTitle.get("Kronberg ab Schwägalp")).toMatchObject({
      remoteEnds: [],
      unknownEnd: "descent",
    });
    expect(byTitle.get("Ende unbekannt")?.unknownEnd).toBe("end");
    expect(byTitle.get("Start unbekannt")).toMatchObject({ unknownEnd: "start" });
    expect(byTitle.get("Täschhütte ab Täsch")).toMatchObject({ descentM: null, unknownEnd: null });
  });
});

it("has the website of a lift stop without timetable data, not that of the place beside it", () => {
  const untimed = { id: "8531022", name: "Jochstock" };
  const start = end("Hütte", { stops: [], kind: "hut", remote: { untimed } });
  const website = (key: string) => {
    const links = { data: { [key]: { url: "https://lift.ch/", source: "timetable" as const } }, asOf: "2026-12-22" };
    const day = { ...NO_DATA, links };
    return filterTours([tour("Tour", { accessPoints: [start] })], parseTourSearch(ALL), day).tours[0]?.remoteEnds[0]
      ?.website;
  };
  expect(website("stop-8531022")).toMatchObject({ value: { url: "https://lift.ch/" }, asOf: "2026-12-22" });
  expect(website(String(start.id))).toBeNull();
});

describe("packTours", () => {
  it("keeps variants and ends without a stop", () => {
    expect(unpackTours(packTours("skitouring", TOURS))).toEqual(TOURS);
    const linked = [tour("Mit Varianten", { variants: [5, 7] })];
    expect(unpackTours(packTours("skitouring", linked))).toEqual(linked);
  });

  it("keeps the titles in other languages, also those of the other sources' entries", () => {
    const titles = { fr: "Cervin", it: "Cervino" };
    const link = {
      source: "camptocamp" as const,
      url: "https://www.camptocamp.org/routes/2/fr",
      id: 2,
      title: "Cervin",
    };
    const translated = tour("Matterhorn", {
      titles,
      alsoAt: [{ ...link, fetchedAt: "2026-12-14T03:00:00.000Z", lang: "fr", titles: { it: "Cervino" } }],
    });
    expect(unpackTours(packTours("skitouring", [translated]))).toEqual([translated]);
  });
});

describe("closures", () => {
  const [first] = TOURS;
  const texts = { title: "Weg", reason: "Steinschlag", dates: "", text: null, url: null };
  const closure = { network: "hiking" as const, hasDetour: true, texts: { de: texts, en: texts }, mapUrl: "" };
  const closures = (
    date: string,
    hasDetour = true,
    stretches = [{ fromKm: 1, toKm: 2, line: [] }],
  ): DayData["closures"] => ({
    data: {
      closures: { a: { ...closure, hasDetour, period: { from: "2026-12-15", to: "2026-12-16" } } },
      tours: { [String(first?.id)]: [{ key: "a", stretches, waypoints: [] }] },
    },
    asOf: "2026-12-14T05:10:00Z",
    date,
  });
  const on = (date: string, activity: TourActivity) =>
    first &&
    tourSummary(
      [{ ...first, activity }],
      first.id,
      { ...parseTourSearch({}), activity },
      { ...NO_DATA, closures: closures(date) },
    );

  it("come with a tour on their days, with their source", () => {
    expect(on("2026-12-15", "hiking")?.closures).toMatchObject({
      value: [{ hasDetour: true }],
      asOf: "2026-12-14T05:10:00Z",
      method: "stated",
    });
    expect(on("2026-12-17", "hiking")?.closures?.value).toEqual([]);
  });

  it("leave a tour out on their days if on its line without a detour, unless asked", () => {
    const hike = first && { ...first, activity: "hiking" as const };
    const search = (params: Record<string, string>) =>
      parseTourSearch({ activity: "hike", weather: "any", conditions: "any", ...params });
    const listed = (found: DayData["closures"], params = {}) =>
      filterTours(hike ? [hike] : [], search(params), { ...NO_DATA, closures: found }).total;
    expect(listed(closures("2026-12-15", false))).toBe(0);
    expect(listed(closures("2026-12-15", false), { closed: "any" })).toBe(1);
    expect(listed(closures("2026-12-15", true))).toBe(1);
    expect(listed(closures("2026-12-17", false))).toBe(1);
    // Only a waypoint is near the closed trail.
    expect(listed(closures("2026-12-15", false, []))).toBe(1);
    const named = filterTours(
      hike ? [hike] : [],
      search({ q: hike?.title ?? "" }),
      { ...NO_DATA, closures: closures("2026-12-15", false) },
      { withLeftOut: true },
    );
    expect(named.tours.map(({ leftOutBy }) => leftOutBy)).toEqual([["closed"]]);
  });

  it("aren't looked for on ski tours, nor known before the first run", () => {
    expect(on("2026-12-15", "skitouring")?.closures).toBeNull();
    expect(
      first && tourSummary(TOURS, first.id, parseTourSearch({ activity: "ski-tour" }), NO_DATA)?.closures,
    ).toBeNull();
  });
});
