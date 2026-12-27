import { describe, expect, it } from "vitest";
import { gradeGroups } from "../grades";
import { GRADE_SCALE, parseTourSearch } from "../tour-search";
import type { TravelDay } from "../travel/tour-day";
import { filterTours, tourSummary, type DayData } from "./filter";
import type { Tour } from "./loaded";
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
  remote: null,
  ...change,
});
const remote = (name: string, kind: End["kind"], stopM: number | null = 6400) =>
  end(name, { stops: [], kind, remote: { stopM } });
const tour = (title: string, change: Partial<Tour> = {}): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
  sources: [
    { source: "camptocamp", url: "https://www.camptocamp.org/routes/1", fetchedAt: "2026-12-14T03:00:00.000Z" },
  ],
  alsoAt: [],
  routeType: "round-trip",
  oneWay: false,
  days: [1],
  grade: { label: "WS", original: "WS", rank: WS },
  ascentM: 1000,
  descentM: 1000,
  highestPointM: 2500,
  aspects: [],
  waypointOrder: null,
  accessPoints: [end("Dorf")],
  hasLine: true,
  variants: [],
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
  tour("Zweitägig", { days: [1, 2] }),
  tour("Dreitägig", { days: [3] }),
];

const NO_DATA: DayData = { travel: null, weather: null, avalanche: null, snow: null, reports: null };
const ALL = { kind: "all", days: "all", weather: "any", conditions: "any" };
const search = (params: Record<string, string | string[]>, data = NO_DATA) =>
  filterTours(TOURS, parseTourSearch({ weather: "any", conditions: "any", sort: "name", ...params }), data);
const titles = (params: Record<string, string | string[]>, data = NO_DATA) =>
  search(params, data).tours.map((found) => found.title);

describe("filterTours by kind", () => {
  it("lists day tours by public transport alone by default, whose start and end have a stop", () => {
    expect(titles({})).toEqual(["Rundtour", "Täschhütte ab Täsch", "Zweitägig"]);
  });

  it("has stages, which start or end at a hut or on a summit, and the rest", () => {
    expect(titles({ kind: "stage" })).toEqual(["Abfahrt vom Gipfel", "Jungfraujoch – Konkordiahütte"]);
    expect(titles({ kind: "other" })).toEqual([
      "Ab Parkplatz",
      "Ende unbekannt",
      "Kronberg ab Schwägalp",
      "Start unbekannt",
    ]);
    expect(titles(ALL)).toHaveLength(TOURS.length);
  });

  it("counts a tour without a connection that day as other, and limits only a known travel time", () => {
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
    expect(titles({}, data)).toEqual(["Rundtour", "Täschhütte ab Täsch", "Zweitägig"]);
    expect(titles({ kind: "other" }, { ...data, travel: { ...travel, back: new Map() } })).toContain("Rundtour");
    expect(titles({ "travel-max": "3" }, data)).toEqual([]);
    // There is a journey to the Jungfraujoch, but none back from the hut.
    expect(titles({ kind: "stage", "travel-max": "3" }, data)).toContain("Jungfraujoch – Konkordiahütte");
    expect(titles({ kind: "other", "travel-max": "3" }, data)).toContain("Ab Parkplatz");
  });
});

describe("filterTours by values that can be missing", () => {
  it("finds a tour for one or two days under both, and offers the days that exist", () => {
    expect(titles({ days: "2" })).toEqual(["Zweitägig"]);
    expect(titles({ days: ["2", "3"] })).toEqual(["Dreitägig", "Zweitägig"]);
    expect(search({}).dayChoices).toEqual([1, 2, 3]);
  });

  it("shows a tour without an ascent only while the range is open", () => {
    expect(titles(ALL)).toContain("Abfahrt vom Gipfel");
    expect(titles({ ...ALL, "ascent-max": "2000" })).not.toContain("Abfahrt vom Gipfel");
  });

  it("shows tours without a grade when no grade or the chip for them is chosen", () => {
    expect(titles({ ...ALL, grade: "WS" })).not.toContain("Start unbekannt");
    expect(titles({ ...ALL, grade: "unknown" })).toEqual(["Start unbekannt"]);
    expect(titles({ ...ALL, grade: ["WS", "unknown"] })).toHaveLength(TOURS.length);
  });

  it("shows tours without a rating only with any rating", () => {
    const noForecast = { ...NO_DATA, weather: { asOf: "2026-12-14T03:00:00Z", points: new Map() } };
    expect(titles({ ...ALL, weather: "fair" }, noForecast)).toEqual([]);
    expect(titles({ ...ALL, conditions: "fair" }, noForecast)).toEqual([]);
    expect(titles(ALL, noForecast)).toHaveLength(TOURS.length);
  });
});

describe("filterTours for the data check", () => {
  const link = { url: "https://www.camptocamp.org/routes/2", fetchedAt: "2026-12-14T03:00:00.000Z" };
  const merged = tour("Zusammengeführt", {
    sources: [
      {
        ...link,
        source: "swisstopo",
        url: "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/1/skitouren/2",
      },
    ],
    alsoAt: [{ ...link, source: "camptocamp", id: 1, title: "Même", gradeLabel: null }],
    hasLine: false,
  });
  const checked = (params: Record<string, string | string[]>) =>
    filterTours([...TOURS, merged], parseTourSearch({ ...ALL, sort: "name", ...params }), NO_DATA).tours.map(
      (found) => found.title,
    );

  it("finds the tours that lack a value", () => {
    expect(checked({ check: "stop" })).toEqual(["Ab Parkplatz", "Abfahrt vom Gipfel", "Jungfraujoch – Konkordiahütte"]);
    expect(checked({ check: "end" })).toEqual(["Ende unbekannt", "Kronberg ab Schwägalp", "Start unbekannt"]);
    expect(checked({ check: "grade" })).toEqual(["Start unbekannt"]);
    expect(checked({ check: "ascent" })).toEqual(["Abfahrt vom Gipfel"]);
    expect(checked({ check: "descent" })).toEqual(["Täschhütte ab Täsch"]);
    expect(checked({ check: "line" })).toEqual(["Zusammengeführt"]);
    expect(checked({ check: ["ascent", "descent"] })).toEqual(["Abfahrt vom Gipfel", "Täschhütte ab Täsch"]);
  });

  it("finds the tours that link each other as variants", () => {
    const summit = { ...end("Gipfel", { kind: null }), kind: "summit" as const };
    const tours = [...TOURS, ...["Von Norden", "Von Süden"].map((way) => tour(`Gipfel: ${way}`, { points: [summit] }))];
    const found = filterTours(tours, parseTourSearch({ ...ALL, sort: "name", check: "variants" }), NO_DATA).tours;
    expect(found.map(({ title, moreRoutes }) => [title, moreRoutes.map((route) => route.title)])).toEqual([
      ["Gipfel: Von Norden", ["Von Süden"]],
      ["Gipfel: Von Süden", ["Von Norden"]],
    ]);
  });

  it("lists the climbs at the same place by how close their grade is", () => {
    const crag = { ...end("Wand", { kind: null }), kind: "crag" as const };
    const climb = (name: string, rank: number | null) =>
      tour(`Wand: ${name}`, {
        activity: "rock_climbing",
        points: [crag],
        grade: rank === null ? null : { label: name, original: name, rank },
      });
    const climbs = [climb("Mittel", 10), climb("Ohne Grad", null), climb("Schwer", 16), climb("Leicht", 8)];
    const search = parseTourSearch({ ...ALL, activity: "climbing", sort: "name" });
    const [middle] = filterTours(climbs, search, NO_DATA).tours.filter(({ title }) => title === "Wand: Mittel");
    expect(middle?.moreRoutes.map(({ title }) => title)).toEqual(["Leicht", "Schwer", "Ohne Grad"]);
  });

  it("lists six variants with a tour of a list, and all when one tour is asked for", () => {
    const summit = { ...end("Gipfel", { kind: null }), kind: "summit" as const };
    const tours = Array.from({ length: 9 }, (_, i) => tour(`Gipfel: Weg ${i}`, { id: 900 + i, points: [summit] }));
    const search = parseTourSearch({ ...ALL, sort: "name" });
    const [listed] = filterTours(tours, search, NO_DATA).tours;
    expect([listed?.moreRoutes.length, listed?.moreRoutesTotal]).toEqual([6, 8]);
    const asked = tourSummary(tours, 900, search, NO_DATA);
    expect(asked?.moreRoutes).toHaveLength(8);
    expect(asked?.moreRoutes.slice(0, 6)).toEqual(listed?.moreRoutes);
  });

  it("links tours that share most of the way, without the target only where it is the same", () => {
    const tours = [
      tour("Gipfel: Ab Bergstation", { id: 901, variants: [902, 903] }),
      tour("Gipfel: Ab Tal", { id: 902, variants: [901] }),
      tour("Höhenweg, Etappe 2: Tal – Gipfel", { id: 903, variants: [901] }),
      tour("Allein", { id: 904 }),
    ];
    const found = filterTours(tours, parseTourSearch({ ...ALL, sort: "name", check: "variants" }), NO_DATA).tours;
    expect(found.map(({ id, moreRoutes }) => [id, moreRoutes.map(({ title }) => title)])).toEqual([
      [901, ["Ab Tal", "Höhenweg, Etappe 2: Tal – Gipfel"]],
      [902, ["Ab Bergstation"]],
      [903, ["Gipfel: Ab Bergstation"]],
    ]);
  });

  it("finds merged tours, and the tours of a source also where another's entry is shown", () => {
    expect(checked({ check: "merged" })).toEqual(["Zusammengeführt"]);
    expect(checked({ source: "swisstopo" })).toEqual(["Zusammengeführt"]);
    expect(checked({ source: "camptocamp" })).toHaveLength(TOURS.length + 1);
    expect(checked({ source: "wanderland" })).toEqual([]);
  });
});

it("doesn't link the tour's own page as a similar tour", () => {
  const url = "https://schweizmobil.ch/de/mountainbikeland/route-490";
  const link = { source: "mountainbikeland" as const, fetchedAt: "2026-12-14T03:00:00.000Z" };
  const alsoAt = [
    { ...link, url, id: 1, title: "Montfort Bike", gradeLabel: null },
    { ...link, url: `${url}1`, id: 2, title: "Andere Route", gradeLabel: null },
  ];
  const montfort = tour("Montfort Bike", { sources: [{ ...link, url }], alsoAt });
  const [found] = filterTours([montfort], parseTourSearch(ALL), NO_DATA).tours;
  expect(found?.similar.map((page) => page.url)).toEqual([`${url}1`]);
});

it("names the other sources' entries as similar tours, with the grade where it differs", () => {
  const link = { source: "camptocamp" as const, fetchedAt: "2026-12-14T03:00:00.000Z" };
  const alsoAt = [
    { ...link, url: "https://www.camptocamp.org/routes/2", id: 2, title: "Même", gradeLabel: "S" },
    { ...link, url: "https://www.camptocamp.org/routes/3", id: 3, title: "Sans cotation", gradeLabel: null },
  ];
  const [found] = filterTours([tour("Tour", { alsoAt })], parseTourSearch(ALL), NO_DATA).tours;
  expect(found?.similar).toMatchObject([
    { site: "Camptocamp", title: "Même", grade: { value: "S" } },
    { site: "Camptocamp", title: "Sans cotation", grade: null },
  ]);
  expect(search(ALL).tours.every(({ similar }) => similar.length === 0)).toBe(true);
});

describe("what a summary says of the ends", () => {
  const byTitle = new Map(search(ALL).tours.map((found) => [found.title, found]));

  it("names the ends without a stop, and says what isn't known", () => {
    expect(byTitle.get("Jungfraujoch – Konkordiahütte")).toMatchObject({
      kind: "stage",
      remoteEnds: [{ name: "Konkordiahütte", stopM: 6400 }],
      unknownEnd: null,
    });
    expect(byTitle.get("Kronberg ab Schwägalp")).toMatchObject({
      kind: "other",
      remoteEnds: [],
      unknownEnd: "descent",
    });
    expect(byTitle.get("Ende unbekannt")?.unknownEnd).toBe("end");
    expect(byTitle.get("Start unbekannt")).toMatchObject({ unknownEnd: "start" });
    expect(byTitle.get("Täschhütte ab Täsch")).toMatchObject({ descentM: null, unknownEnd: null });
  });
});

describe("packTours", () => {
  it("keeps days, variants and ends without a stop", () => {
    expect(unpackTours(packTours("skitouring", TOURS))).toEqual(TOURS);
    const linked = [tour("Mit Varianten", { variants: [5, 7] })];
    expect(unpackTours(packTours("skitouring", linked))).toEqual(linked);
  });
});
