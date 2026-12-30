import { describe, expect, it } from "vitest";
import { noticeShapes } from "./shapes";
import type { NoticeTour } from "./tour";
import { matchWildlife, wildlifeOn, type WildlifeZone } from "./wildlife";

const zone = (south: number, own: Partial<WildlifeZone> = {}): WildlifeZone => ({
  kind: "rest-zone",
  name: "Zone",
  rule: { de: "Zutrittsverbot", fr: "Interdiction d’accès", it: "Divieto di accesso" },
  isBinding: true,
  season: "20.12. - 30.04.",
  period: { from: "12-20", to: "04-30" },
  extra: null,
  lang: "de",
  url: null,
  outline: [
    [
      [
        [8.59, south],
        [8.61, south],
        // About a meter beside the edge.
        [8.61001, south + 0.005],
        [8.61, south + 0.01],
        [8.59, south + 0.01],
        [8.59, south],
      ],
    ],
  ],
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
const data = matchWildlife(
  [tour(1), tour(2, { line: null, waypoints: [{ name: "Gipfel", lon: 8.6, lat: 46.655 }] }), tour(3, { line: [] })],
  {
    winter: zone(46.61, { name: "Winter" }),
    summer: zone(46.63, { name: "Sommer", season: "01.04. - 30.06.", period: { from: "04-01", to: "06-30" } }),
    words: zone(46.65, { name: "Skisaison", season: "Skisaison.", period: null }),
    far: zone(47),
  },
);
const on = (date: string, id = 1) => wildlifeOn(data, id, date, { lon: 8.6, lat: 46.65 });
const inSeason = (date: string) => on(date).zones.map(({ name }) => name);

describe("matchWildlife", () => {
  it("lists a tour's zones in the order it meets them, and keeps only zones on a tour", () => {
    expect(data.tours["1"]?.map(({ key }) => key)).toEqual(["winter", "summer", "words"]);
    expect(Object.keys(data.zones)).toEqual(["winter", "summer", "words"]);
    expect(data.tours).not.toHaveProperty("3");
  });

  it("finds a tour without a line by its waypoints", () => {
    expect(data.tours["2"]).toEqual([{ key: "words", parts: [], waypoints: ["Gipfel"] }]);
  });

  it("stores simpler outlines", () => {
    expect(data.zones.winter?.outline[0]?.[0]).toHaveLength(5);
  });
});

describe("wildlifeOn", () => {
  it("has a season across New Year from its first to its last day", () => {
    const [before, first, newYear, last, after] = [
      "2026-12-19",
      "2026-12-20",
      "2027-01-01",
      "2027-04-30",
      "2027-05-01",
    ];
    expect([first, newYear, last].every((date) => inSeason(date).includes("Winter"))).toBe(true);
    expect([before, after].some((date) => inSeason(date).includes("Winter"))).toBe(false);
  });

  it("names the zones out of season with it, and always shows one whose season is in words", () => {
    expect(inSeason("2027-08-01")).toEqual(["Skisaison"]);
    expect(on("2027-08-01").outOfSeason).toEqual([
      { kind: "rest-zone", name: "Winter", season: "20.12. - 30.04." },
      { kind: "rest-zone", name: "Sommer", season: "01.04. - 30.06." },
    ]);
    expect(inSeason("2027-04-15")).toEqual(["Winter", "Sommer", "Skisaison"]);
  });

  it("opens the map with both layers at the tour, or at Switzerland without a place", () => {
    const layers = "layers=ch.bafu.wrz-wildruhezonen_portal;ch.bafu.wrz-jagdbanngebiete_select";
    expect(on("2027-01-01").mapUrl).toMatch(/center=26\d{5},11\d{5}&z=8/);
    expect(on("2027-01-01").mapUrl).toContain(layers);
    expect(wildlifeOn(data, 3, "2027-01-01", null)).toMatchObject({ zones: [], outOfSeason: [] });
    expect(wildlifeOn(data, 3, "2027-01-01", null).mapUrl).not.toContain("center");
  });

  it("gives the map only the outlines in season", () => {
    const drawn = (date: string) =>
      (JSON.parse(noticeShapes({ closures: null, firing: null }, on(date))) as { wildlife: unknown[] }).wildlife;
    expect(drawn("2027-04-15")).toHaveLength(3);
    expect(drawn("2027-08-01")).toHaveLength(1);
  });
});
