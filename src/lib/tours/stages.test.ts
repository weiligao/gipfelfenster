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
  remote: stop ? null : { untimed: null },
});
const tour = (title: string, accessPoints: End[], points: End[] = [], rest: Partial<Tour> = {}): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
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
  aspects: [],
  waypointOrder: null,
  accessPoints,
  points: points.map(({ stops: _stops, remote: _remote, ...point }) => point),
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

  it("lists the tours that start at the hut a tour leads to, also where they come back to it", () => {
    const across = tour("Dorf: Über den Pass", [HUT, VALLEY], [end("Pass", 2800, 7, "pass")], { oneWay: true });
    const down = tour("Hütte SAC: Abstieg", [HUT, VALLEY], [HUT], { oneWay: true });
    const tours = [fromHut, across, down, tour("Hütte SAC: Von Kies", [end("Kies", 1000, -3, "stop", true)], [HUT])];
    expect(listed(toHut, tours)).toEqual([
      ["after", "Hütte SAC", "Dorf: Über den Pass", "Gipfel: Von der Hütte"],
      ["descent", "Hütte SAC", "Hütte SAC: Abstieg"],
    ]);
    // The same for a way there that ends at the hut, or whose way down isn't drawn.
    const oneWay = { routeType: "traverse", oneWay: true } as const;
    const all = ["Dorf: Über den Pass", "Hütte SAC: Abstieg", "Gipfel: Von der Hütte"];
    expect(listed(tour("Hütte SAC: Höhenweg", [VALLEY, HUT], [HUT], oneWay), tours)).toEqual([
      ["after", "Hütte SAC", ...all],
    ]);
    expect(listed(tour("Hütte SAC: Aufstieg", [VALLEY], [HUT], oneWay), tours)).toEqual([
      ["after", "Hütte SAC", ...all],
    ]);
  });

  it("tells the hut a tour starts at from the one it leads to", () => {
    const secondHut = end("Zweite Hütte", 2700, 14, "hut");
    const between = tour("Zweite Hütte: Von der Hütte SAC", [HUT], [secondHut]);
    const on = tour("Gipfel: Von der zweiten Hütte", [secondHut], [SUMMIT]);
    expect(listed(between, [toHut, on])).toEqual([
      ["both", "Hütte SAC", "Hütte SAC: Von Dorf"],
      ["after", "Zweite Hütte", "Gipfel: Von der zweiten Hütte"],
    ]);
  });

  it("lists no loops from a summit, nor tours from a hut with a stop", () => {
    const loop = tour("Rundtour", [SUMMIT], [end("Pass", 2800, 7, "pass")]);
    expect(listed(tour("Gipfel: Von Dorf", [VALLEY], [SUMMIT]), [loop])).toEqual([]);
    const served = { ...HUT, stops: VALLEY.stops, remote: null };
    expect(listed(toHut, [tour("Gipfel: Von der Hütte", [served], [SUMMIT])])).toEqual([]);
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
    expect(listed(tour("Gipfel: Von Kies", [VALLEY], [SUMMIT]), [down])).toEqual([
      ["descent", "Gipfel", "Gipfel: Abfahrt nach Dorf"],
    ]);
  });

  it("starts with a tour that has a stop, then the easiest", () => {
    const graded = (title: string, from: End, rank: number) =>
      tour(title, [from], [HUT], { grade: { label: "", original: "", rank } });
    const other = end("Andere Hütte", 2300, -4, "hut");
    const ways = [graded("schwer", VALLEY, 5), graded("ohne ÖV", other, 1), graded("leicht", VALLEY, 2)];
    expect(listed(fromHut, ways)).toEqual([["both", "Hütte SAC", "leicht", "schwer", "ohne ÖV"]]);
  });

  it("has none at a stop, for another activity or for climbs", () => {
    const pass = { ...HUT, name: "Pass", kind: "pass" as const, stops: VALLEY.stops, remote: null };
    expect(listed(tour("Gipfel: Vom Pass", [pass], [SUMMIT]), [toHut])).toEqual([]);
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
