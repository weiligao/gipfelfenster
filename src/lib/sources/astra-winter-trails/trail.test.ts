import { describe, expect, it } from "vitest";
import { NamedPlaces } from "../../tours/named-places";
import { siteOf } from "../../tours/sources";
import { lineBlob } from "../line-blob";
import realp from "./fixtures/snowshoe-78310.json";
import { mapTrails } from "./trail";

const AS_OF = "2027-01-05T03:47:00.000Z";
const PAGE = "https://schweizmobil.ch/de/schneeschuhwandern/route-377";
/** Over a hill, 4 km from west to east, on SchweizMobil. */
const trail = {
  NrR_ID: "69062",
  NrR: "377",
  NameR: "Test Trail",
  BeschreibR: "Westdorf–Hügel–Ostdorf",
  AOrt: "Westdorf",
  ZOrt: "Ostdorf",
  Richtung: "beide",
  HoeheAufR: 300,
  HoeheAbR: 200,
  HoeheMaxR: 1500,
  TechnikR: "mittel",
  ChmURL_de: PAGE as string | null,
  geom: lineBlob([
    [2_600_000, 1_200_000, 1200],
    [2_602_000, 1_200_400, 1500],
    [2_604_000, 1_200_000, 1300],
  ]),
};
const map = (...rows: unknown[]) => mapTrails(rows, new NamedPlaces([]), AS_OF).map(({ leg }) => leg);

describe("mapTrails", () => {
  it("maps a real trail of a canton, linked to the federal map as SchweizMobil has no page on it", () => {
    const [leg] = map({ ...realp, geom: Buffer.from(realp.geom, "base64") });
    expect(leg).toMatchObject({
      source: "snowshoe_trails",
      record: { kind: "trail", externalId: "78310" },
      activity: "snowshoeing",
      title: realp.NameR,
      routeType: "round-trip",
      ascentM: realp.HoeheAufR,
      descentM: realp.HoeheAbR,
      highestPointM: realp.HoeheMaxR,
      grade: { source: { name: "Schneeschuhwandern Schweiz (ASTRA)" }, method: "parsed", asOf: AS_OF },
    });
    expect(leg?.accessPoints).toHaveLength(1);
    expect(leg?.line?.length).toBeGreaterThan(100);
    expect(leg && siteOf(leg)).toBe("map.geo.admin.ch");
  });

  it("maps a trail of SchweizMobil's under its number, with its page, ends and grade", () => {
    const [leg] = map(trail);
    expect(leg).toMatchObject({
      record: { externalId: "377" },
      title: "Test Trail",
      url: PAGE,
      routeType: "traverse",
      oneWay: false,
      highestPointM: 1500,
      grade: { value: { label: "WT2", original: "mittel" }, source: { url: PAGE } },
    });
    expect(leg?.accessPoints.map((end) => end.name)).toEqual(["Westdorf", "Ostdorf"]);
    expect(leg?.waypointOrder?.externalIds).toEqual(["377-start", leg?.points[0]?.externalId, "377-end"]);
    expect(leg && siteOf(leg)).toBe("SchweizMobil");
  });

  it("centers the federal map on the trail", () => {
    const [leg] = map({ ...trail, ChmURL_de: null });
    expect(leg?.url).toBe(
      "https://map.geo.admin.ch/#/map?lang=de&center=2602000,1200200&z=6&topic=ech&layers=ch.astra.schneeschuhwanderwege",
    );
  });

  it("doesn't take a signpost's number for the name of an end", () => {
    const [leg] = map({ ...trail, AOrt: "156284", ZOrt: "BE-97602" });
    expect(leg?.accessPoints.map((end) => end.name)).toEqual(["Start", "Ende"]);
  });

  it("goes only one way where the signs do", () => {
    expect(map({ ...trail, Richtung: "nur in Richtung Start - Ziel" })[0]?.oneWay).toBe(true);
  });

  it("throws on a value it doesn't know, so a changed format fails the import", () => {
    expect(() => map({ ...trail, TechnikR: "extrem" })).toThrow();
  });
});
