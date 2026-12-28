import { describe, expect, it } from "vitest";
import {
  combine,
  gapBetween,
  lineAsDone,
  openConnections,
  parseStages,
  stageDays,
  stagesParam,
  total,
  withStage,
} from "./combined";
import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

let id = 0;
type End = Tour["accessPoints"][number] & { kind: PointKind };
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
const tour = (title: string, accessPoints: End[], points: End[], climb: [number, number], oneWay = false): Tour => ({
  id: ++id,
  activity: "skitouring",
  title,
  sources: [{ source: "swisstopo", url: `https://example.org/${id}`, fetchedAt: "2026-12-14T03:00:00.000Z" }],
  alsoAt: [],
  variants: [],
  approachUrl: null,
  routeType: accessPoints.length > 1 ? "traverse" : "round-trip",
  oneWay,
  grade: null,
  ascentM: climb[0],
  descentM: climb[1],
  highestPointM: null,
  aspects: [],
  waypointOrder: null,
  accessPoints,
  points: points.map(({ stops: _stops, remote: _remote, ...point }) => point),
  hasLine: true,
});

const VALLEY = end("Dorf", 1200, 0, "stop", true);
const HUT = end("Hütte SAC", 2500, 5, "hut");
const SUMMIT = end("Gipfel", 3200, 9, "summit");
const toHut = tour("Hütte SAC: Von Dorf", [VALLEY], [HUT], [1300, 1300]);
const fromHut = tour("Gipfel: Von der Hütte", [HUT], [SUMMIT], [700, 700]);
const over = tour("Höhenweg", [VALLEY, HUT], [], [1400, 100]);

describe("the stages in the URL", () => {
  it("keeps their order and the nights between them", () => {
    const stages = [
      { id: 12, night: false },
      { id: 34, night: true },
      { id: 56, night: false },
    ];
    expect(stagesParam(stages)).toBe("12_34-56");
    expect(parseStages("12_34-56")).toEqual(stages);
    expect(stageDays(stages)).toEqual([0, 1, 1]);
    expect(stagesParam(withStage(stages, 7, "before", true))).toBe("7_12_34-56");
    expect(stagesParam(withStage(stages, 7, "after", false))).toBe("12_34-56-7");
  });

  it("takes nothing else, nor more than ten", () => {
    for (const text of ["", "a", "12_", "-12", "12,34", "12__34", "12345678901", "1-2-3-4-5-6-7-8-9-10-11"]) {
      expect(parseStages(text)).toBeNull();
    }
    expect(parseStages("1-2-3-4-5-6-7-8-9-10")).toHaveLength(10);
  });
});

describe("combine", () => {
  const ways = (...tours: Tour[]) => combine(tours).map(({ way }) => way);

  it("does a tour to a hut only up before the night there, and only down after it", () => {
    const uses = combine([toHut, fromHut, toHut]);
    expect(uses.map(({ way }) => way)).toEqual(["up", "whole", "down"]);
    expect(uses.map(({ ascentM, descentM }) => [ascentM, descentM])).toEqual([
      [1300, 0],
      [700, 700],
      [0, 1300],
    ]);
    // One arrives and leaves in the village.
    expect([uses[0]?.start?.name, uses[2]?.end?.name]).toEqual(["Dorf", "Dorf"]);
    expect(total(uses.map(({ ascentM }) => ascentM))).toBe(2000);
  });

  it("leaves a tour whole where nothing meets it", () => {
    expect(ways(toHut)).toEqual(["whole"]);
    expect(ways(toHut, toHut)).toEqual(["whole", "whole"]);
  });

  it("turns a traverse around where that meets the next, but not one that goes one way", () => {
    expect(ways(fromHut, over)).toEqual(["whole", "reverse"]);
    expect(combine([fromHut, over])[1]).toMatchObject({ ascentM: 100, descentM: 1400, end: { name: "Dorf" } });
    expect(ways(fromHut, { ...over, oneWay: true })).toEqual(["whole", "whole"]);
  });

  it("names the places where one stage ends far from the start of the next", () => {
    const [first, second] = combine([fromHut, { ...over, oneWay: true }]);
    expect(first && second && gapBetween(first, second)).toEqual({ from: "Hütte SAC", to: "Dorf" });
    const [up, on] = combine([toHut, fromHut]);
    expect(up && on && gapBetween(up, on)).toBeNull();
  });
});

it("has no total when a stage has no value", () => {
  expect(total([1, null])).toBeNull();
});

it("offers what goes on from the open ends only", () => {
  const tours = [toHut, fromHut];
  const open = (...chosen: [Tour, ...Tour[]]) =>
    openConnections(chosen[0], chosen.at(-1) ?? chosen[0], combine(chosen), tours).map(({ relation, place }) => [
      relation,
      place,
    ]);
  expect(open(fromHut)).toEqual([
    ["before", "Hütte SAC"],
    ["after", "Hütte SAC"],
  ]);
  expect(open(toHut)).toEqual([["after", "Hütte SAC"]]);
  expect(open(toHut, fromHut)).toEqual([["after", "Hütte SAC"]]);
  expect(open(toHut, fromHut, toHut)).toEqual([]);
});

describe("lineAsDone", () => {
  const at = (north: number, meters: number) => [8, 46.5 + north / 111.2, meters];
  const [valley, middle, hut] = [at(0, 1200), at(2.5, 1800), at(5, 2500)];
  const back = [8.02, 46.5 + 2.5 / 111.2, 1700];
  const [up, , down] = combine([toHut, fromHut, toHut]);
  const line = (vertices: number[][], use: typeof up) => use && lineAsDone(vertices, use);

  it("cuts a tour there and back at its target", () => {
    const loop = [valley, middle, hut, back, valley];
    expect(line(loop, up)).toEqual([valley, middle, hut]);
    expect(line(loop, down)).toEqual([hut, back, valley]);
  });

  it("goes back the way it came where the source draws only one way, in either direction", () => {
    // It goes on a little past the vertex nearest the hut.
    const past = at(5.05, 2505);
    for (const oneWay of [
      [valley, middle, hut, past],
      [past, hut, middle, valley],
    ]) {
      expect(line(oneWay, up)).toEqual([valley, middle, hut]);
      expect(line(oneWay, down)).toEqual([hut, middle, valley]);
    }
  });

  it("turns a crossing to the way it is done, and leaves a whole tour as it is", () => {
    const [, reverse] = combine([fromHut, over]);
    expect(line([valley, middle, hut], reverse)).toEqual([hut, middle, valley]);
    expect(line([hut, middle, valley], reverse)).toEqual([hut, middle, valley]);
    const [whole] = combine([toHut]);
    expect(line([valley, hut, back, valley], whole)).toEqual([valley, hut, back, valley]);
  });
});
