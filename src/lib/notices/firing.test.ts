import { describe, expect, it } from "vitest";
import { firingOn, matchFiring, type FiringZone } from "./firing";
import type { NoticeTour } from "./tour";

const page = { de: "https://example.org/de", en: "https://example.org/en" };
const zone = (south: number, own: Partial<FiringZone> = {}): FiringZone => ({
  range: "Platz",
  zone: "Zielgebiet",
  outline: [
    [
      [
        [8.59, south],
        [8.61, south],
        [8.61, south + 0.01],
        [8.59, south + 0.01],
        [8.59, south],
      ],
    ],
  ],
  page,
  days: { "2026-12-15": { times: [{ from: "08:00", to: "12:00" }], notice: page } },
  ...own,
});
const tour = (id: number, own: Partial<NoticeTour> = {}): NoticeTour => ({
  id,
  line: [
    { lon: 8.6, lat: 46.6 },
    { lon: 8.6, lat: 46.7 },
  ],
  waypoints: [],
  ...own,
});
const zones = { north: zone(46.65), south: zone(46.61, { days: {} }), far: zone(47) };
const until = "2026-12-20";
const data = matchFiring(
  [
    tour(1),
    tour(2, { line: null, waypoints: [{ name: "Gipfel", lon: 8.6, lat: 46.655 }] }),
    tour(3, { line: [], waypoints: [{ name: "Tal", lon: 8.7, lat: 46.655 }] }),
  ],
  { zones, until },
);

describe("matchFiring", () => {
  it("lists a tour's zones in the order it meets them, and keeps only zones on a tour", () => {
    expect(data.tours["1"]?.map(({ key }) => key)).toEqual(["south", "north"]);
    expect(Object.keys(data.zones).toSorted()).toEqual(["north", "south"]);
    expect(data.tours).not.toHaveProperty("3");
  });

  it("finds a tour without a line by its waypoints, and names them only where the line isn't inside", () => {
    expect(data.tours["2"]).toEqual([{ key: "north", parts: [], waypoints: ["Gipfel"] }]);
    const both = tour(4, { waypoints: [{ name: "Gipfel", lon: 8.6, lat: 46.655 }] });
    expect(matchFiring([both], { zones, until }).tours["4"]?.at(-1)?.waypoints).toEqual([]);
  });
});

describe("firingOn", () => {
  it("has the zones with firing that day, and the range on every day", () => {
    const on = (date: string) => firingOn(data, 1, date);
    expect(on("2026-12-15").firing).toMatchObject([{ range: "Platz", times: [{ from: "08:00", to: "12:00" }] }]);
    expect(on("2026-12-16")).toEqual({ ranges: [{ name: "Platz", page }], isPublished: true, firing: [] });
  });

  it("says when the notices for the day aren't out yet", () => {
    expect(firingOn(data, 1, "2026-12-20").isPublished).toBe(true);
    expect(firingOn(data, 1, "2026-12-21").isPublished).toBe(false);
  });

  it("has nothing for a tour through no zone", () => {
    expect(firingOn(data, 3, "2026-12-15")).toMatchObject({ ranges: [], firing: [] });
  });
});
