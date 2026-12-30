import { describe, expect, it } from "vitest";
import type { LonLat } from "../../geo";
import type { GradedFerrata } from "../openstreetmap/via-ferratas";
import diavolo from "./fixtures/diavolo.json";
import {
  gradesOf,
  hardest,
  joined,
  knownAs,
  kmToLine,
  namedFerratas,
  parsePieces,
  parseRoadNames,
  sharesWord,
  type Ferrata,
  type KnownFerrata,
} from "./ferrata";

/** A place this many meters east and north of one in the Alps. */
const at = (east: number, north = 0): LonLat => ({ lon: 8.5 + east / 76_400, lat: 46.65 + north / 111_200 });
const line = (from: number, to: number, north = 0) => [at(from, north), at(to, north)];
const ferrata = (pieces: LonLat[][], name = "Klettersteig Rotstock", id = "a"): Ferrata => ({ id, name, pieces });

describe("swisstopo's via ferratas", () => {
  it("reads the pieces and the names of roads", () => {
    const pieces = parsePieces(diavolo.pieces);
    const names = parseRoadNames(diavolo.names);
    expect(names).toMatchObject([{ id: "ae7a4a84-8c34-4475-a8b3-9a39dcc9117b", name: "Via ferrata del Diavolo" }]);
    expect(namedFerratas(pieces, names)).toEqual([{ id: names[0]?.id, name: names[0]?.name, pieces }]);
  });

  it("fails without a column", () => {
    expect(() => parseRoadNames("NAME;STATUS\nx;offiziell")).toThrow("NAME_UUID, OBJEKTART, E, N");
  });

  it("puts the pieces of a name together, with an unnamed one that touches them, and leaves out others", () => {
    const pieces = [line(0, 100), line(300, 400), line(400, 450), line(2000, 2100)];
    const names = [at(50), at(350)].map((position) => ({ id: "a", name: "Klettersteig Rotstock", position }));
    expect(namedFerratas(pieces, names)).toEqual([ferrata(pieces.slice(0, 3))]);
  });

  it("joins the pieces at their nearest ends, whatever their direction", () => {
    const [a, b, c] = [line(0, 100), line(200, 110), line(210, 300)];
    const whole = joined(ferrata([c, a, b]));
    const upward = [...a, ...b.toReversed(), ...c];
    expect([upward, upward.toReversed()]).toContainEqual(whole);
  });

  it("keeps the longest part where the gap is too wide for a path", () => {
    expect(joined(ferrata([line(0, 100), line(500, 700)]))).toEqual(line(500, 700));
  });
});

it("measures the distance to a line between its vertices", () => {
  expect(kmToLine(at(500, 30), line(0, 1000))).toBeCloseTo(0.03, 3);
  expect(kmToLine(at(30), [at(0)])).toBeCloseTo(0.03, 3);
});

describe("OpenStreetMap's grades", () => {
  const entry = (level: number, vertices: LonLat[], more: Partial<GradedFerrata> = {}): GradedFerrata => ({
    type: "way",
    url: `https://www.openstreetmap.org/way/${level}`,
    name: null,
    scale: String(level),
    level,
    vertices,
    ...more,
  });

  it("go to the nearest via ferrata, also when they grade a part or have the approach too", () => {
    const [part, longer, away] = [
      entry(2, line(0, 100, 10)),
      entry(3, [at(-3000), at(-2000), at(-1000), at(0), at(1000)]),
      entry(4, line(0, 1000, 200)),
    ];
    const near = ferrata([line(0, 1000)]);
    const next = ferrata([line(0, 1000, 40)], "Klettersteig Brunni", "b");
    expect(gradesOf([near, next], [part, longer, away])).toEqual(new Map([["a", [part, longer]]]));
  });

  it("go to the via ferrata of their name first, even if only a part of the lines is the same", () => {
    const named = entry(4, [at(0), at(300, 200), at(600, 200), at(900, 200)], { name: "Rotstock" });
    const [own, other] = [
      ferrata([[at(0), at(300), at(600), at(900)]]),
      ferrata([line(0, 900, 190)], "Klettersteig Brunni", "b"),
    ];
    expect(gradesOf([other, own], [named])).toEqual(new Map([["a", [named]]]));
  });

  it("are the route's, else the hardest part's", () => {
    const [easy, hard] = [entry(2, []), entry(4, [])];
    const route = entry(3, [], { type: "relation" });
    expect(hardest([easy, hard])).toBe(hard);
    expect(hardest([easy, hard, route])).toBe(route);
    expect(hardest([])).toBeNull();
  });
});

describe("sharesWord", () => {
  it.each([
    ["Chäligang-Klettersteig", "Engstligenalp: Par la Via Ferrata du Chälligang", true],
    ["Klettersteig Rigidalstockgrat", "Rigidalstock: Arête et face S", true],
    ["Klettersteig Gantrisch", "Via ferrata Tichodrome", false],
    ["Klettersteig Pinut", "Klettersteig Zug", false],
  ])("compares %s with %s", (a, b, shares) => {
    expect(sharesWord(a, b)).toBe(shares);
  });
});

describe("knownAs", () => {
  const known = (more: Partial<KnownFerrata>): KnownFerrata => ({
    externalId: "1",
    title: "Via ferrata",
    hasGrade: true,
    points: [],
    starts: [],
    line: null,
    ...more,
  });
  const own = ferrata([line(0, 100)]);
  const isKnown = (entry: Partial<KnownFerrata>) => knownAs(own, [own.name], [known(entry)]).length > 0;

  it("finds the one there under any name, also along a line with few vertices", () => {
    expect(isKnown({ points: [{ name: "Brunni", position: at(0, 40) }] })).toBe(true);
    expect(isKnown({ line: line(-2000, 2000, 20) })).toBe(true);
  });

  it("finds one farther away by its name in the title or at its start", () => {
    const summit = { name: "Brunni", position: at(0, 1000) };
    expect(isKnown({ title: "Rotstock: Via ferrata", points: [summit] })).toBe(true);
    expect(isKnown({ starts: [{ name: "Rotstock, Parkplatz", position: at(0, 1000) }] })).toBe(true);
    expect(isKnown({ title: "Rotstock: Via ferrata", points: [{ ...summit, position: at(0, 2000) }] })).toBe(false);
  });

  it("keeps apart others nearby, even from the same car park", () => {
    expect(isKnown({ points: [{ name: "Brunni", position: at(0, 90) }] })).toBe(false);
    expect(isKnown({ starts: [{ name: "Brunni", position: at(0) }] })).toBe(false);
  });
});
