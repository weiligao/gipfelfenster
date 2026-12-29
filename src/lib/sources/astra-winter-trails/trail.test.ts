import { describe, expect, it } from "vitest";
import { lv95ToLonLat } from "../../geo";
import { NamedPlaces, type NamedPlace } from "../../tours/named-places";
import { siteOf } from "../../tours/sources";
import { lineBlob } from "../line-blob";
import realp from "./fixtures/snowshoe-78310.json";
import reussenbiel from "./fixtures/winter-78312.json";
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
  LaengeR: 4.1,
  ZeitStZiR: 95,
  ZeitZiStR: 85,
  TechnikR: "mittel",
  ChmURL_de: PAGE as string | null,
  geom: lineBlob([
    [2_600_000, 1_200_000, 1200],
    [2_602_000, 1_200_400, 1500],
    [2_604_000, 1_200_000, 1300],
  ]),
};
const map = (...rows: unknown[]) =>
  mapTrails("snowshoe_trails", rows, new NamedPlaces([]), AS_OF).map(({ leg }) => leg);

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

  it.each([
    ["Westdorf–Hügel–Ostdorf", ["Westdorf", "Ostdorf"]],
    ["West-Dorf - Hügel - Ostdorf, Kirche", ["West-Dorf", "Ostdorf, Kirche"]],
    ["Stichroute: Westdorf–Ostdorf", ["Westdorf", "Ostdorf"]],
    ["Accès Ostdorf", ["Start", "Ende"]],
  ])("names an end that has only a signpost's number from the description %s", (BeschreibR, names) => {
    const [leg] = map({ ...trail, AOrt: "156284", ZOrt: "BE-97602", BeschreibR });
    expect(leg?.accessPoints.map((end) => end.name)).toEqual(names);
  });

  it.each(["_VZ GR-L_1257_431", "_VZ Hochwacht West", "_"])("doesn't take the code %s for a name", (code) => {
    const [leg] = map({ ...trail, AOrt: code, ZOrt: code });
    expect(leg?.accessPoints.map((end) => end.name)).toEqual(["Westdorf", "Ostdorf"]);
  });

  it("has swisstopo's name for the place the description names, not that of an inn there", () => {
    const position = lv95ToLonLat([2_600_000, 1_200_000]);
    const inn = { id: "1", kind: "hut", name: "Gasthaus", position, elevationM: 1200 } as const;
    const stop = { id: "2", kind: "stop", name: "Westdorf, Post", position, elevationM: 1200 } as const;
    const startOf = (...places: NamedPlace[]) =>
      mapTrails("snowshoe_trails", [{ ...trail, AOrt: "156284" }], new NamedPlaces(places), AS_OF)[0]?.leg
        .accessPoints[0];
    expect(startOf(inn)).toMatchObject({ name: "Westdorf", placeKind: "hut" });
    expect(startOf(inn, stop)).toMatchObject({ name: "Westdorf, Post", placeKind: "stop" });
  });

  it("goes only one way where the signs do", () => {
    expect(map({ ...trail, Richtung: "nur in Richtung Start - Ziel" })[0]?.oneWay).toBe(true);
  });

  it("keeps the source's length and walking times, the way back only where the signs lead there", () => {
    expect(map(trail)[0]?.stated).toEqual({ walkingMin: 95, walkingBackMin: 85, distanceKm: 4.1 });
    expect(map({ ...trail, Richtung: "nur in Richtung Start - Ziel" })[0]?.stated?.walkingBackMin).toBeNull();
    // 0: the source states none.
    const none = map({ ...trail, ZeitStZiR: 0, ZeitZiStR: 0 })[0]?.stated;
    expect(none).toEqual({ walkingMin: null, walkingBackMin: null, distanceKm: 4.1 });
  });

  it("throws on a value it doesn't know, so a changed format fails the import", () => {
    expect(() => map({ ...trail, TechnikR: "extrem" })).toThrow();
    expect(() => map({ ...trail, ChmURL_de: "https://schweizmobil.ch/de/winterwandern/route-377" })).toThrow("page");
  });
});

describe("mapTrails with winter hiking trails", () => {
  const { TechnikR: _, ...plain } = trail;
  const mapWinter = (row: unknown) => mapTrails("winter_trails", [row], new NamedPlaces([]), AS_OF)[0]?.leg;

  it("maps a real trail of a canton without a grade, linked to its layer on the federal map", () => {
    const leg = mapWinter({ ...reussenbiel, geom: Buffer.from(reussenbiel.geom, "base64") });
    expect(leg).toMatchObject({
      source: "winter_trails",
      record: { kind: "trail", externalId: "78312" },
      activity: "winter_hiking",
      title: reussenbiel.NameR,
      url: expect.stringMatching(/layers=ch\.astra\.winterwanderwege$/),
      routeType: "round-trip",
      ascentM: 40,
      descentM: 40,
      highestPointM: 1446,
      grade: null,
    });
    // Its ends have only a signpost's number.
    expect(leg?.accessPoints.map(({ name }) => name)).toEqual(["Andermatt"]);
  });

  it("takes ends less than 1 km apart for a loop only in the same place", () => {
    const geom = lineBlob([
      [2_600_000, 1_200_000, 600],
      [2_605_000, 1_200_000, 1500],
      [2_600_900, 1_200_000, 620],
    ]);
    expect(mapWinter({ ...plain, geom, ChmURL_de: null, AOrt: "Zermatt", ZOrt: "Täsch" })?.routeType).toBe("traverse");
    expect(mapWinter({ ...plain, geom, ChmURL_de: null, AOrt: "Zermatt", ZOrt: "Zermatt" })?.routeType).toBe(
      "round-trip",
    );
  });

  it("maps a trail of SchweizMobil's under its number, with its page there", () => {
    const url = "https://schweizmobil.ch/de/winterwandern/route-162";
    const leg = mapWinter({ ...plain, ChmURL_de: url });
    expect(leg).toMatchObject({ record: { externalId: "162" }, url });
    expect(leg && siteOf(leg)).toBe("SchweizMobil");
  });
});
