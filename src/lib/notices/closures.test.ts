import { describe, expect, it } from "vitest";
import { closuresOn, matchClosures, type ClosedTrail, type Closure, type ClosureTour } from "./closures";

const texts = { title: "Weg", reason: "Steinschlag", dates: "", text: null, url: null };
const trail = (key: string, lat: number, closure: Partial<Closure> = {}): ClosedTrail => ({
  key,
  closure: {
    network: "hiking",
    hasDetour: false,
    period: null,
    texts: { de: texts, en: texts },
    mapUrl: "https://map.geo.admin.ch",
    ...closure,
  },
  line: [
    { lon: 8.6, lat },
    { lon: 8.6, lat: lat + 0.005 },
  ],
});
const tour = (id: number, own: Partial<ClosureTour> = {}): ClosureTour => ({
  id,
  networks: ["hiking"],
  line: [
    { lon: 8.6, lat: 46.6 },
    { lon: 8.6, lat: 46.7 },
  ],
  waypoints: [],
  ...own,
});
const keysOf = (data: ReturnType<typeof matchClosures>, id: number) => data.tours[String(id)]?.map(({ key }) => key);

describe("matchClosures", () => {
  it("lists a tour's closures in the order it meets them, and keeps only closures on a tour", () => {
    const data = matchClosures(
      [tour(1), tour(2, { line: [] })],
      [trail("b", 46.68), trail("a", 46.62), trail("c", 47)],
    );
    expect(keysOf(data, 1)).toEqual(["a", "b"]);
    expect(data.tours).not.toHaveProperty("2");
    expect(Object.keys(data.closures).toSorted()).toEqual(["a", "b"]);
  });

  it("looks only at the networks the tour uses", () => {
    const bike = trail("bike", 46.62, { network: "mountain-bike" });
    const data = matchClosures([tour(1), tour(2, { networks: ["hiking", "mountain-bike"] })], [bike]);
    expect(Object.keys(data.tours)).toEqual(["2"]);
  });

  it("checks a tour without a line at its waypoints, and names them", () => {
    const waypoints = [
      { name: "Brücke", lon: 8.6, lat: 46.622 },
      { name: "Gipfel", lon: 8.7, lat: 46.622 },
    ];
    const data = matchClosures([tour(1, { line: null, waypoints })], [trail("a", 46.62)]);
    expect(data.tours["1"]).toEqual([{ key: "a", stretches: [], waypoints: ["Brücke"] }]);
    // With a line, that decides.
    expect(matchClosures([tour(1, { line: [], waypoints })], [trail("a", 46.62)]).tours).toEqual({});
  });
});

describe("closuresOn", () => {
  const data = matchClosures(
    [tour(1)],
    [
      trail("range", 46.62, { period: { from: "2026-12-15", to: "2026-12-20" } }),
      trail("words", 46.64, { texts: { de: { ...texts, title: "Pfad" }, en: texts } }),
    ],
  );
  const count = (date: string) => closuresOn(data, 1, date).length;

  it("counts a range of days only on these, and dates in words always", () => {
    expect(["2026-12-14", "2026-12-15", "2026-12-20", "2026-12-21"].map(count)).toEqual([1, 2, 2, 1]);
  });

  it("makes one of stretches with the same texts", () => {
    const split = matchClosures(
      [tour(1)],
      [trail("a", 46.62), trail("b", 46.64), trail("c", 46.66, { hasDetour: true })],
    );
    const [first, second] = closuresOn(split, 1, "2026-12-15");
    expect(first?.stretches).toHaveLength(2);
    expect(second).toMatchObject({ hasDetour: true });
  });

  it("has none for a tour without", () => {
    expect(closuresOn(data, 2, "2026-12-15")).toEqual([]);
  });
});
