import { describe, expect, it } from "vitest";
import type { Tour } from "./loaded";
import { connections, seriesOf } from "./stages";
import type { PointKind } from "./waypoint-kinds";

let id = 0;
type End = Tour["accessPoints"][number] & { kind: PointKind };
/** A place `north` km north of the others; `stop`: whether it has one. */
const end = (name: string, elevationM: number, north: number, kind: PointKind, stop = false): End => ({
  id: ++id,
  kind,
  name,
  elevationM,
  position: { lon: 8, lat: 46.5 + north / 111.2 },
  forecastPage: null,
  stops: stop ? [{ id: "8501001", name }] : [],
  stopIsThere: stop,
  remote: stop ? null : { untimed: null },
});
const tour = (title: string, accessPoints: End[], points: End[] = [], rest: Partial<Tour> = {}): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
  lang: "de",
  titles: null,
  sources: [{ source: "swisstopo", url: `https://example.org/${id}`, fetchedAt: "2026-12-14T03:00:00.000Z" }],
  alsoAt: [],
  variants: [],
  approachUrl: null,
  routeType: accessPoints.length > 1 ? "traverse" : "round-trip",
  oneWay: false,
  grade: null,
  ascentM: null,
  descentM: null,
  highestPointM: null,
  climbFrom: null,
  aspects: [],
  waypointOrder: null,
  accessPoints,
  points: points.map(({ stops: _stops, stopIsThere: _there, remote: _remote, ...point }) => point),
  hasLine: true,
  ...rest,
});

const VALLEY = end("Dorf", 1200, 0, "stop", true);
const HUT = end("Hütte SAC", 2500, 5, "hut");
const SUMMIT = end("Gipfel", 3200, 9, "summit");

describe("connections", () => {
  /** What the page lists, by title. */
  const listed = (of: Tour, tours: Tour[]) =>
    connections(of, [...tours, of]).map(({ relation, place, tours: there }) => [
      relation,
      place,
      ...there.map(({ title }) => title),
    ]);

  const toHut = tour("Hütte SAC: Von Dorf", [VALLEY], [HUT]);
  const fromHut = tour("Gipfel: Von der Hütte", [HUT], [SUMMIT]);

  it("lists the ways to the hut a tour starts at and comes back to", () => {
    expect(listed(fromHut, [toHut])).toEqual([["both", "Hütte SAC", "Hütte SAC: Von Dorf"]]);
  });

  it("lists the tours that start at a tour's target, also where they come back to it", () => {
    const across = tour("Dorf: Über den Pass", [HUT, VALLEY], [end("Pass", 2800, 7, "pass")], { oneWay: true });
    const down = tour("Hütte SAC: Abstieg", [HUT, VALLEY], [HUT], { oneWay: true });
    const tours = [fromHut, across, down, tour("Hütte SAC: Von Kies", [end("Kies", 1000, -3, "stop", true)], [HUT])];
    // The ways down also end where the tour starts, but that is a village.
    expect(listed(toHut, tours)).toEqual([
      ["after", "Hütte SAC", "Dorf: Über den Pass", "Hütte SAC: Abstieg", "Gipfel: Von der Hütte"],
    ]);
  });

  it("tells the place a tour starts at from the one it leads to", () => {
    const secondHut = end("Zweite Hütte", 2700, 14, "hut");
    const between = tour("Zweite Hütte: Von der Hütte SAC", [HUT], [secondHut]);
    const on = tour("Gipfel: Von der zweiten Hütte", [secondHut], [SUMMIT]);
    expect(listed(between, [toHut, on])).toEqual([
      ["both", "Hütte SAC", "Hütte SAC: Von Dorf"],
      ["after", "Zweite Hütte", "Gipfel: Von der zweiten Hütte"],
    ]);
  });

  /** A loop from `place`, and what is listed for it: a loop, a tour away from there and one that ends there. */
  const atPlace = (place: End) => {
    const kies = end("Kies", 1000, -3, "stop", true);
    return listed(tour("Runde", [place], [end("See", 1300, 1, "lake")]), [
      tour("Rundtour", [place], [end("Pass", 2300, 3, "pass")]),
      tour("Höhenweg", [place, kies], [], { oneWay: true }),
      tour("Talweg", [kies, place], [], { oneWay: true }),
    ]);
  };

  it("lists a tour once that fits before and after, at a hut or pass without a stop", () => {
    const all = [
      ["before", "Ort", "Talweg"],
      ["both", "Ort", "Rundtour"],
      ["after", "Ort", "Höhenweg"],
    ];
    expect(atPlace(end("Ort", 2000, 0, "hut"))).toEqual(all);
    expect(atPlace(end("Ort", 2000, 0, "pass"))).toEqual(all);
  });

  it("goes on from a hut whose stop is near but not right there, as the Britanniahütte's at Felskinn", () => {
    const near = { ...HUT, stops: [{ id: "8501002", name: "Bergstation" }], remote: null };
    const other = tour("Horn: Von der Hütte", [near], [SUMMIT]);
    expect(listed(other, [toHut])).toEqual([["both", "Hütte SAC", "Hütte SAC: Von Dorf"]]);
    expect(listed({ ...other, accessPoints: [{ ...near, stopIsThere: true }] }, [toHut])).toEqual([]);
  });

  it("has none in a village, at a car park without a stop or at a pass or inn with one", () => {
    // The data has inns on a road as huts.
    expect(atPlace(end("Gasthof", 1600, 0, "hut", true))).toEqual([]);
    expect(atPlace(VALLEY)).toEqual([]);
    expect(atPlace(end("Parkplatz", 1800, 0, "place"))).toEqual([]);
    expect(atPlace({ ...end("Parkplatz", 1800, 0, "place"), kind: null } as unknown as End)).toEqual([]);
    const pass = end("Pass", 2000, 0, "pass", true);
    expect(atPlace(pass)).toEqual([]);
    // Nor for a loop whose highest place is that pass.
    expect(listed(tour("Runde", [pass], [pass]), [tour("Höhenweg", [pass, VALLEY], [], { oneWay: true })])).toEqual([]);
  });

  it("lists the tours from a hut a tour leads to, also with a stop", () => {
    const hut = end("Hütte am Bus", 1990, 5, "hut", true);
    const on = tour("Gipfel: Von der Hütte", [hut], [SUMMIT]);
    expect(listed(tour("Hütte am Bus: Von Dorf", [VALLEY], [hut]), [on])).toEqual([
      ["after", "Hütte am Bus", "Gipfel: Von der Hütte"],
    ]);
  });

  it("takes a traverse only the way it is described, also where the source doesn't have it one way", () => {
    const down = tour("Überschreitung: Hütte SAC >> Dorf", [HUT, VALLEY]);
    const up = tour("Überschreitung: Dorf >> Hütte SAC", [VALLEY, HUT]);
    expect(listed(fromHut, [down, up])).toEqual([
      ["before", "Hütte SAC", "Überschreitung: Dorf >> Hütte SAC"],
      ["after", "Hütte SAC", "Überschreitung: Hütte SAC >> Dorf"],
    ]);
  });

  it("lists the ways down from a summit a tour leads to, also with a lift", () => {
    const top = end("Gipfel", 3200, 9, "summit", true);
    const down = tour("Gipfel: Abfahrt nach Kies", [top, end("Kies", 1000, -3, "stop", true)], [top], { oneWay: true });
    const up = tour("Gipfel: Von Dorf", [VALLEY], [top]);
    expect(listed(up, [down])).toEqual([["after", "Gipfel", "Gipfel: Abfahrt nach Kies"]]);
    expect(listed(down, [up])).toEqual([["before", "Gipfel", "Gipfel: Von Dorf"]]);
  });

  it("takes the sources' slightly different places for one, but not a neighbor", () => {
    const near = (north: number, elevationM: number) =>
      listed(fromHut, [tour("Hütte SAC: Von Dorf", [VALLEY], [end("Hütte", elevationM, north, "hut")])]);
    expect(near(5.1, 2520)).toHaveLength(1);
    expect(near(5.2, 2500)).toEqual([]);
    expect(near(5, 2540)).toEqual([]);
  });

  it("tells what comes before a traverse from what comes after", () => {
    const secondHut = end("Zweite Hütte", 2700, 14, "hut");
    const across = tour("Gipfel: Überschreitung", [HUT, secondHut], [SUMMIT], { oneWay: true });
    const down = tour("Dorf: Von der zweiten Hütte", [secondHut, VALLEY], [], { oneWay: true });
    expect(listed(across, [toHut, down])).toEqual([
      ["before", "Hütte SAC", "Hütte SAC: Von Dorf"],
      ["after", "Zweite Hütte", "Dorf: Von der zweiten Hütte"],
    ]);
  });

  it("lists a way down for a tour whose own isn't drawn, and the ways up for the descent", () => {
    const up = tour("Gipfel: Von Dorf", [VALLEY], [SUMMIT], { routeType: "traverse", oneWay: true });
    const down = tour("Gipfel: Abfahrt nach Dorf", [SUMMIT, VALLEY], [SUMMIT], { oneWay: true });
    expect(listed(up, [down])).toEqual([["after", "Gipfel", "Gipfel: Abfahrt nach Dorf"]]);
    expect(listed(down, [up])).toEqual([["before", "Gipfel", "Gipfel: Von Dorf"]]);
    // A tour with its own way back can also go down there.
    expect(listed(tour("Gipfel: Von Kies", [end("Kies", 1000, -3, "stop", true)], [SUMMIT]), [down])).toEqual([
      ["after", "Gipfel", "Gipfel: Abfahrt nach Dorf"],
    ]);
  });

  it("starts with a tour that has a stop, then the easiest", () => {
    const graded = (title: string, from: End, rank: number) =>
      tour(title, [from], [HUT], { grade: { label: "", original: "", rank } });
    const other = end("Andere Hütte", 2300, -4, "hut");
    const ways = [graded("schwer", VALLEY, 5), graded("ohne ÖV", other, 1), graded("leicht", VALLEY, 2)];
    expect(listed(fromHut, ways)).toEqual([["both", "Hütte SAC", "leicht", "schwer", "ohne ÖV"]]);
  });

  it("goes on from a traverse's last access point, not from one it passes", () => {
    const pass = end("Pass", 2000, 3, "pass");
    const across = tour("Hütte SAC: Über den Pass", [VALLEY, pass, HUT]);
    const fromPass = tour("Horn: Vom Pass", [pass], [end("Horn", 2700, 4, "summit")]);
    expect(listed(across, [fromHut, fromPass])).toEqual([["after", "Hütte SAC", "Gipfel: Von der Hütte"]]);
  });

  it("has none for another activity or for climbs", () => {
    expect(listed(fromHut, [{ ...toHut, activity: "hiking" }])).toEqual([]);
    const climb = (each: Tour): Tour => ({ ...each, activity: "rock_climbing" });
    expect(listed(climb(fromHut), [climb(toHut)])).toEqual([]);
  });
});

describe("seriesOf", () => {
  const page = (route: number, stage: number) => `https://schweizmobil.ch/de/wanderland/route-${route}/etappe-${stage}`;
  const stage = (name: string, route: number, number: number, alsoAt: Tour["alsoAt"] = []) =>
    tour(`${name}, Etappe ${number}: A${number} – B${number}`, [], [], {
      activity: "hiking",
      sources: [{ source: "wanderland", url: page(route, number), fetchedAt: "2026-12-14T03:00:00.000Z" }],
      alsoAt,
    });

  it("lists the stages of a signposted route in order, also one listed under another route", () => {
    const [first, tenth] = [stage("Via Alpina", 1, 1), stage("Via Alpina", 1, 10)];
    const shared = stage("Höhenweg", 7, 3, [
      { ...first.sources[0], id: ++id, title: "Via Alpina, Etappe 2: Elm – Linthal", url: page(1, 2) },
    ] as Tour["alsoAt"]);
    const tours = [tenth, shared, first, stage("Anderer", 11, 1)];
    expect(
      seriesOf(first, tours).map(({ name, stages }) => [name, stages.map((each) => [each.number, each.title])]),
    ).toEqual([
      [
        "Via Alpina",
        [
          [1, "A1 – B1"],
          [2, "Elm – Linthal"],
          [10, "A10 – B10"],
        ],
      ],
    ]);
    expect(seriesOf(shared, tours).map(({ name }) => name)).toEqual(["Höhenweg", "Via Alpina"]);
  });

  it("has none for a tour that isn't a numbered stage", () => {
    expect(seriesOf(tour("Gipfel", [VALLEY]), [])).toEqual([]);
  });
});
