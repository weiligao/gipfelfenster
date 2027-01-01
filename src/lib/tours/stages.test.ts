import { describe, expect, it } from "vitest";
import type { Tour } from "./loaded";
import { stagesBeside } from "./stages";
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
  distanceKm: null,
  highestPointM: null,
  climbFrom: null,
  aspects: [],
  skiStyles: [],
  waypointOrder: null,
  accessPoints,
  points: points.map(({ stops: _stops, stopIsThere: _there, remote: _remote, ...point }) => point),
  hasLine: true,
  ...rest,
});

const VALLEY = end("Dorf", 1200, 0, "stop", true);
const HUT = end("Hütte SAC", 2500, 5, "hut");
const SUMMIT = end("Gipfel", 3200, 9, "summit");

/** What the page lists, by title. */
const listed = (of: Tour, tours: Tour[]) => {
  const { previous, next } = stagesBeside(of, [...tours, of]);
  return { previous: previous.map(({ title }) => title), next: next.map(({ title }) => title) };
};

describe("stagesBeside", () => {
  const toHut = tour("Hütte SAC: Von Dorf", [VALLEY], [HUT]);
  const fromHut = tour("Gipfel: Von der Hütte", [HUT], [SUMMIT]);
  const kies = end("Kies", 1000, -3, "stop", true);

  it("lists the way to the hut a tour starts at and comes back to, before and after it", () => {
    expect(listed(fromHut, [toHut])).toEqual({ previous: ["Hütte SAC: Von Dorf"], next: ["Hütte SAC: Von Dorf"] });
  });

  it("lists what starts at a tour's target before what starts where it comes back to", () => {
    const secondHut = end("Zweite Hütte", 2700, 14, "hut");
    const between = tour("Zweite Hütte: Von der Hütte SAC", [HUT], [secondHut]);
    const on = tour("Gipfel: Von der zweiten Hütte", [secondHut], [SUMMIT]);
    expect(listed(between, [toHut, on])).toEqual({
      previous: ["Hütte SAC: Von Dorf"],
      next: ["Gipfel: Von der zweiten Hütte", "Hütte SAC: Von Dorf"],
    });
  });

  /** What is listed for a loop from `place`, of a tour away from there and one that ends there. */
  const atPlace = (place: End) =>
    listed(tour("Runde", [place], [end("See", 1300, 1, "lake")]), [
      tour("Höhenweg", [place, kies], [], { oneWay: true }),
      tour("Talweg", [kies, place], [], { oneWay: true }),
    ]);
  const none = { previous: [], next: [] };

  it("goes on from a hut or pass without a stop right there, as the Britanniahütte's at Felskinn", () => {
    const both = { previous: ["Talweg"], next: ["Höhenweg"] };
    expect(atPlace(end("Hütte", 2000, 0, "hut"))).toEqual(both);
    expect(atPlace(end("Pass", 2000, 0, "pass"))).toEqual(both);
    expect(atPlace({ ...end("Hütte", 2000, 0, "hut", true), stopIsThere: false })).toEqual(both);
  });

  it("has none in a village, at a car park, or at a pass or inn with a stop", () => {
    // The data has inns on a road as huts.
    expect(atPlace(end("Gasthof", 1600, 0, "hut", true))).toEqual(none);
    expect(atPlace(VALLEY)).toEqual(none);
    expect(atPlace(end("Parkplatz", 1800, 0, "place"))).toEqual(none);
    const pass = end("Pass", 2000, 0, "pass", true);
    expect(atPlace(pass)).toEqual(none);
    // Nor for a loop whose highest place is that pass.
    expect(listed(tour("Runde", [pass], [pass]), [tour("Höhenweg", [pass, VALLEY], [], { oneWay: true })])).toEqual(
      none,
    );
  });

  it("goes on from the hut a tour leads to, also with a stop", () => {
    const hut = end("Hütte am Bus", 1990, 5, "hut", true);
    const on = tour("Gipfel: Von der Hütte", [hut], [SUMMIT]);
    expect(listed(tour("Hütte am Bus: Von Dorf", [VALLEY], [hut]), [on])).toEqual({
      previous: [],
      next: ["Gipfel: Von der Hütte"],
    });
  });

  it("takes a traverse only the way it is described, also where the source doesn't have it one way", () => {
    const down = tour("Hütte SAC >> Dorf", [HUT, VALLEY]);
    const up = tour("Dorf >> Hütte SAC", [VALLEY, HUT]);
    const loop = tour("Gipfel: Rundtour", [HUT], [SUMMIT]);
    expect(listed(loop, [down, up])).toEqual({ previous: ["Dorf >> Hütte SAC"], next: ["Hütte SAC >> Dorf"] });
  });

  it("goes on from a traverse's last access point, not from one it passes", () => {
    const pass = end("Pass", 2000, 3, "pass");
    const across = tour("Hütte SAC: Über den Pass", [VALLEY, pass, HUT]);
    const fromPass = tour("Horn: Vom Pass", [pass], [end("Horn", 2700, 4, "summit")]);
    expect(listed(across, [fromHut, fromPass])).toEqual({ previous: [], next: ["Gipfel: Von der Hütte"] });
  });

  it("goes on from the target of a tour whose way down isn't known", () => {
    const up = tour("Gipfel: Von Dorf", [VALLEY], [SUMMIT], { routeType: "traverse", oneWay: true });
    const down = tour("Gipfel: Abfahrt nach Kies", [SUMMIT, kies], [SUMMIT], { oneWay: true });
    expect(listed(up, [down])).toEqual({ previous: [], next: ["Gipfel: Abfahrt nach Kies"] });
    expect(listed(down, [up])).toEqual({ previous: ["Gipfel: Von Dorf"], next: [] });
  });

  it("has no previous stage where the start isn't known", () => {
    expect(listed(tour("Hütte SAC: Unbekannt", [], [HUT]), [fromHut]).previous).toEqual([]);
  });

  it("takes the sources' slightly different places for one, but not a neighbor", () => {
    const near = (north: number, elevationM: number) =>
      listed(fromHut, [tour("Hütte SAC: Von Dorf", [VALLEY], [end("Hütte", elevationM, north, "hut")])]).previous;
    expect(near(5.1, 2520)).toHaveLength(1);
    expect(near(5.2, 2500)).toEqual([]);
    expect(near(5, 2540)).toEqual([]);
  });

  it("starts with what comes from elsewhere, then what has a stop, then the easiest", () => {
    const graded = (title: string, from: End, target: End, rank: number) =>
      tour(title, [from], [target], { grade: { label: "", original: "", rank } });
    const other = end("Andere Hütte", 2300, -4, "hut");
    const tours = [
      graded("Runde", HUT, end("Horn", 2700, 4, "summit"), 1),
      graded("schwer", VALLEY, HUT, 5),
      graded("ohne ÖV", other, HUT, 1),
      graded("leicht", VALLEY, HUT, 2),
    ];
    expect(listed(fromHut, tours).previous).toEqual(["leicht", "schwer", "ohne ÖV", "Runde"]);
  });

  it("leaves out variants, other activities and climbs", () => {
    expect(listed(fromHut, [tour("Gipfel: Über den Grat", [HUT], [SUMMIT])])).toEqual(none);
    expect(listed(fromHut, [{ ...toHut, activity: "hiking" }])).toEqual(none);
    const climb = (each: Tour): Tour => ({ ...each, activity: "rock_climbing" });
    expect(listed(climb(fromHut), [climb(toHut)])).toEqual(none);
  });
});

describe("stagesBeside on a signposted route", () => {
  const page = (route: number, stage: number) => `https://schweizmobil.ch/de/wanderland/route-${route}/etappe-${stage}`;
  const stage = (route: number, number: number, alsoAt: Tour["alsoAt"] = []) =>
    tour(`Route ${route}, Etappe ${number}`, [], [], {
      activity: "hiking",
      sources: [{ source: "wanderland", url: page(route, number), fetchedAt: "2026-12-14T03:00:00.000Z" }],
      alsoAt,
    });
  const [first, tenth] = [stage(1, 1), stage(1, 10)];
  const shared = stage(7, 3, [
    { ...first.sources[0], id: ++id, title: "Route 1, Etappe 2", lang: "de", titles: null, url: page(1, 2) },
  ]);
  const tours = [tenth, shared, first, stage(11, 1), stage(7, 4)];

  it("has the stages next to it by number, also where they don't meet, and one listed under another route", () => {
    expect(listed(first, tours)).toEqual({ previous: [], next: ["Route 7, Etappe 3"] });
    expect(listed(tenth, tours)).toEqual({ previous: ["Route 7, Etappe 3"], next: [] });
  });

  it("has those of every route it belongs to", () => {
    expect(listed(shared, tours)).toEqual({
      previous: ["Route 1, Etappe 1"],
      next: ["Route 7, Etappe 4", "Route 1, Etappe 10"],
    });
  });
});
