import { expect, it } from "vitest";
import { climbNote } from "./climb-from";
import type { Tour } from "./loaded";

const start = (name: string, elevationM: number | null): Tour["accessPoints"][number] => ({
  id: 1,
  name,
  elevationM,
  position: { lon: 8, lat: 46.5 },
  forecastPage: null,
  stops: [],
  kind: null,
  stopIsThere: false,
  remote: null,
});
const from = { elevationM: 3030, name: "Britanniahütte SAC", withLift: false };
const allalinhorn: Tour = {
  id: 1,
  activity: "skitouring",
  title: "Allalinhorn",
  lang: "de",
  titles: null,
  sources: [{ source: "camptocamp", url: "https://example.org", fetchedAt: "2026-12-14T03:00:00.000Z" }],
  alsoAt: [],
  variants: [],
  approachUrl: null,
  routeType: "round-trip",
  oneWay: false,
  grade: null,
  ascentM: 1100,
  descentM: 1100,
  distanceKm: null,
  highestPointM: 4027,
  climbFrom: from,
  aspects: [],
  skiStyles: [],
  waypointOrder: null,
  accessPoints: [start("Saas-Fee", 1810)],
  points: [],
  hasLine: false,
};
const note = (change: Partial<Tour>) => climbNote({ ...allalinhorn, ...change });

it("says from where an ascent is counted that is much less than from the start", () => {
  const saasFee = { name: "Saas-Fee", elevationM: 1810 };
  expect(note({})).toEqual({ ...from, start: saasFee, withDescent: true });
  // Not known from where.
  expect(note({ climbFrom: null })).toEqual({
    ...{ elevationM: null, name: null, withLift: false },
    ...{ start: saasFee, withDescent: true },
  });
});

it("has none where the ascent fits a start, or where a value is missing", () => {
  expect(note({ ascentM: 2217 })).toBeNull();
  // 20 % less, or 150 m: authors round.
  expect(note({ ascentM: 1800 })).toBeNull();
  expect(note({ ascentM: 100, highestPointM: 2050 })).toBeNull();
  expect(note({ accessPoints: [start("Saas-Fee", 1810), start("Felskinn", 2989)] })).toBeNull();
  expect(note({ ascentM: null })).toBeNull();
  expect(note({ highestPointM: null })).toBeNull();
  expect(note({ accessPoints: [start("Saas-Fee", null)] })).toBeNull();
});

it("goes by the start of a traverse, not by its higher end", () => {
  const ends = [start("Saas-Fee", 1810), start("Felskinn", 2989)];
  const over: Partial<Tour> = { routeType: "traverse", accessPoints: ends };
  expect(note({ ...over, waypointOrder: [1, 2] })?.start.name).toBe("Saas-Fee");
  expect(note({ ...over, accessPoints: ends.toReversed(), waypointOrder: [2, 1] })).toBeNull();
  // Its direction isn't known.
  expect(note(over)).toBeNull();
});

it("is about the descent only where that leads back to the same place", () => {
  expect(note({ descentM: 2217 })?.withDescent).toBe(false);
  expect(note({ descentM: null })?.withDescent).toBe(false);
  expect(note({ routeType: "traverse" })?.withDescent).toBe(false);
});

it("leaves other sources alone, whose starts are found by their ascent", () => {
  expect(note({ sources: [{ ...allalinhorn.sources[0], source: "swisstopo" }] })).toBeNull();
});
