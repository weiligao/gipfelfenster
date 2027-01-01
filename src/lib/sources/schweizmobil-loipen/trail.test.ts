import { describe, expect, it } from "vitest";
import { distanceKm } from "../../geo";
import type { SkiStyle } from "../../ski-styles";
import { NamedPlaces } from "../../tours/named-places";
import { siteOf } from "../../tours/sources";
import { lineBlob } from "../line-blob";
import andermatt from "./fixtures/andermatt-471.json";
import laSagne from "./fixtures/la-sagne-336.json";
import { mapTrails } from "./trail";

const AS_OF = "2027-01-08T03:47:00.000Z";
type Point = [east: number, north: number, elevationM: number];
/** 4 km from west to east, with a vertex every kilometer. */
const [a, b, c, d, e]: [Point, Point, Point, Point, Point] = [
  [2_600_000, 1_200_000, 1200],
  [2_601_000, 1_200_000, 1210],
  [2_602_000, 1_200_000, 1250.4],
  [2_603_000, 1_200_000, 1220],
  [2_604_000, 1_200_000, 1215],
];
const trail = {
  NrR: "999",
  NameR: "Test-Loipe",
  Abwicklung: "Hinweg",
  AOrt: "Westdorf",
  ZOrt: "Ostdorf",
  Richtung: "beide",
  HoeheAufR: 60,
  HoeheAbR: 40,
  LaengeR: 4,
  KonditionR: "medium",
  geom: lineBlob([a, b, c, d, e]),
};
const styles = new Map<string, SkiStyle[]>([["471", ["classic"]]]);
const map = (...rows: unknown[]) =>
  mapTrails(rows, { places: new NamedPlaces([]), styles, asOf: AS_OF }).map(({ leg }) => leg);
const real = (row: typeof andermatt) => map({ ...row, geom: Buffer.from(row.geom, "base64") })[0];

describe("mapTrails", () => {
  it("maps a real loop that goes one way, with its page on SchweizMobil", () => {
    const leg = real(andermatt);
    expect(leg).toMatchObject({
      source: "cross_country_trails",
      record: { kind: "trail", externalId: "471" },
      activity: "cross_country_skiing",
      title: "Andermatt-Loipe",
      url: "https://schweizmobil.ch/de/langlaufen/route-471",
      routeType: "round-trip",
      oneWay: true,
      skiStyles: ["classic"],
      ascentM: 20,
      descentM: 20,
      stated: { walkingMin: null, walkingBackMin: null, distanceKm: 4 },
      grade: { value: { label: "easy", rank: 1 }, source: { name: "SchweizMobil" }, method: "stated", asOf: AS_OF },
    });
    expect(leg?.accessPoints.map(({ name }) => name)).toEqual(["Andermatt, Nordic House"]);
    expect(leg && siteOf(leg)).toBe("SchweizMobil");
  });

  it("maps a real trail between two villages", () => {
    const leg = real(laSagne);
    expect(leg).toMatchObject({ routeType: "traverse", oneWay: false, skiStyles: [] });
    expect(leg?.accessPoints.map(({ name }) => name)).toEqual(["La Corbatière", "Les Ponts-de-Martel"]);
  });

  it("reads the highest point from the line", () => {
    expect(map(trail)[0]?.highestPointM).toBe(1250);
  });

  it("drops the row of another way back, which repeats the trail", () => {
    expect(map(trail, { ...trail, Abwicklung: "Rückweg" })).toHaveLength(1);
  });

  it.each([
    ["in order", [[a, b], [b, c], [c, d, e]]], // prettier-ignore
    ["out of order", [[a, b], [c, d, e], [b, c]]], // prettier-ignore
    ["turned around", [[a, b], [e, d, c], [c, b]]], // prettier-ignore
  ])("joins the parts of a line %s end to end", (_, parts) => {
    const line = map({ ...trail, geom: lineBlob(...parts) })[0]?.line ?? [];
    expect(line).toEqual(map(trail)[0]?.line);
  });

  it("keeps a small gap, and throws on one that would cut across the terrain", () => {
    const from = (east: number) => lineBlob([a, b], [[east, 1_200_000, 1210], c, d, e]);
    const [leg] = map({ ...trail, geom: from(2_601_054) });
    expect(leg?.line).toHaveLength(6);
    const [, before, after] = leg?.line ?? [];
    expect(before && after && distanceKm(before, after)).toBeCloseTo(0.054, 3);
    expect(() => map({ ...trail, geom: from(2_601_150) })).toThrow("Trail 999 has a gap of 150 m");
  });

  it("throws on a value it doesn't know, so a changed format fails the import", () => {
    expect(() => map({ ...trail, KonditionR: "extreme" })).toThrow();
    expect(() => map({ ...trail, Abwicklung: "Variante" })).toThrow();
  });
});
