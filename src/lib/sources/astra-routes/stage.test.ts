import { describe, expect, it } from "vitest";
import { lineBlob } from "../line-blob";
import furka from "./fixtures/mountainbikeland-409.json";
import lungerersee from "./fixtures/veloland-701.json";
import pazolastock from "./fixtures/wanderland-676.json";
import { NamedPlaces } from "../../tours/named-places";
import { UNKNOWN_LANGUAGE } from "../../tours/titles";
import { mapStages, type AstraSource } from "./stage";

const AS_OF = "2026-12-24T03:47:00.000Z";
const route = { NrR: "7", NameR: "Test Bike", Typ_TR: "regional", Richtung: "beide" };
/** Over a pass, 10 km from west to east. */
const stage = {
  NrR: "7",
  NrEtappe: 1,
  Abwicklung: "Hinweg",
  HoeheAufE: 900,
  HoeheAbE: 700,
  DistanzE: 12,
  ZeitStZiE: 4.583333333333333,
  ZeitZiStE: 0,
  NameS: "Westdorf",
  NameZ: "Ostdorf",
  TechnikE: "medium",
  KonditionE: "easy",
  geom: lineBlob([
    [2_600_000, 1_200_000, 600],
    [2_605_000, 1_200_000, 1500],
    [2_610_000, 1_200_000, 800],
  ]),
};
const map = (
  routes: unknown[],
  stages: unknown[],
  source: AstraSource = "mountainbikeland",
  places = new NamedPlaces([]),
  ways: unknown[] = [],
) => mapStages(source, { routes, stages, ways }, places, AS_OF).map(({ leg }) => leg);

describe("mapStages", () => {
  it("maps a real loop: one start, the grade and the page", () => {
    const [leg] = map([furka.route], [{ ...furka.stage, geom: Buffer.from(furka.stage.geom, "base64") }]);
    expect(leg).toMatchObject({
      record: { kind: "stage", externalId: "409-0-out" },
      activity: "mountain_biking",
      title: "Furka Bike",
      url: "https://schweizmobil.ch/de/mountainbikeland/route-409",
      routeType: "round-trip",
      ascentM: 1300,
      descentM: 1300,
      grade: { value: { label: "S2", original: "difficult" }, method: "parsed", asOf: AS_OF },
    });
    expect(leg?.accessPoints.map((point) => point.name)).toEqual(["Andermatt"]);
    // Nothing is named there, as the test has no places: only the highest place is a waypoint.
    expect(leg?.points).toMatchObject([{ kind: "top", name: "" }]);
    expect(leg?.waypointOrder?.externalIds).toEqual(["409-0-out-start", leg?.points[0]?.externalId]);
  });

  it("maps a real hike of Wanderland, with its own page and grade", () => {
    const stage = { ...pazolastock.stage, geom: Buffer.from(pazolastock.stage.geom, "base64") };
    const [leg] = map([pazolastock.route], [stage], "wanderland");
    expect(leg).toMatchObject({
      source: "wanderland",
      activity: "hiking",
      title: "Pazolastock-Rheinquelle-Weg",
      url: "https://schweizmobil.ch/de/wanderland/route-676",
      routeType: "round-trip",
      grade: { value: { label: "T2", original: "medium" }, source: { name: "Wanderland Schweiz (ASTRA)" } },
    });
  });

  it("maps a real tour of Veloland, graded by the fitness it takes", () => {
    const stage = { ...lungerersee.stage, geom: Buffer.from(lungerersee.stage.geom, "base64") };
    const [leg] = map([lungerersee.route], [stage], "veloland");
    expect(leg).toMatchObject({
      source: "veloland",
      activity: "cycling",
      title: "Lungererseerundfahrt",
      url: "https://schweizmobil.ch/de/veloland/route-701",
      routeType: "round-trip",
      grade: { value: { label: "easy", original: "easy" }, source: { name: "Veloland Schweiz (ASTRA)" } },
    });
  });

  it("fails on a stage without the level its source is graded by", () => {
    expect(() => map([route], [{ ...stage, TechnikE: null }])).toThrow("has no TechnikE");
    expect(() => map([route], [{ ...stage, KonditionE: null }], "veloland")).toThrow("has no KonditionE");
    expect(map([route], [{ ...stage, TechnikE: null }], "veloland")).toHaveLength(1);
  });

  it("grades a barrier-free trail T1: its level is for wheelchairs", () => {
    const trail = { ...route, Typ_TR: "handicap" };
    const [leg] = map([trail], [{ ...stage, TechnikE: "difficult" }], "wanderland");
    expect(leg?.grade?.value).toMatchObject({ label: "T1", original: "handicap-difficult" });
  });

  it("takes ends less than 200 m apart for a loop, and none farther apart, also in the same place", () => {
    const typeEndingAt = (x: number) => {
      const geom = lineBlob([
        [2_600_000, 1_200_000, 600],
        [2_605_000, 1_200_000, 1500],
        [x, 1_200_000, 620],
      ]);
      return map([route], [{ ...stage, geom, NameZ: stage.NameS }])[0]?.routeType;
    };
    expect(typeEndingAt(2_600_150)).toBe("round-trip");
    expect(typeEndingAt(2_600_900)).toBe("traverse");
  });

  it("maps a stage of a longer route, from its start to its end only", () => {
    const [leg] = map([route], [stage, { ...stage, NrEtappe: 2 }]);
    expect(leg).toMatchObject({
      title: "Test Bike, Etappe 1: Westdorf – Ostdorf",
      url: "https://schweizmobil.ch/de/mountainbikeland/route-7/etappe-1",
      routeType: "traverse",
      oneWay: true,
      highestPointM: 1500,
    });
    expect(leg?.accessPoints.map((point) => point.name)).toEqual(["Westdorf", "Ostdorf"]);
  });

  it("translates the word for a stage, the only one in the title that isn't a name", () => {
    const [leg] = map([route], [stage, { ...stage, NrEtappe: 2 }]);
    expect(leg).toMatchObject({
      title: "Test Bike, Etappe 1: Westdorf – Ostdorf",
      lang: UNKNOWN_LANGUAGE,
      titles: {
        fr: "Test Bike, étape 1: Westdorf – Ostdorf",
        it: "Test Bike, tappa 1: Westdorf – Ostdorf",
        en: "Test Bike, stage 1: Westdorf – Ostdorf",
      },
    });
  });

  it("swaps the names, ascent and descent of another way back", () => {
    const [out, back] = map([route], [stage, { ...stage, Abwicklung: "Rückweg" }]);
    // One stage, but two tours: their names tell them apart.
    expect([out?.title, back?.title]).toEqual(["Test Bike: Westdorf – Ostdorf", "Test Bike: Ostdorf – Westdorf"]);
    expect(back).toMatchObject({ record: { externalId: "7-1-back" }, ascentM: 700, descentM: 900, oneWay: true });
    expect(back?.accessPoints.map((point) => point.name)).toEqual(["Ostdorf", "Westdorf"]);
  });

  it("allows both directions only where the way back is the same and the route may be ridden so", () => {
    const same = { ...stage, Abwicklung: "Identischer Hin- und Rückweg" };
    expect(map([route], [same])[0]?.oneWay).toBe(false);
    expect(map([{ ...route, Richtung: "nur in Richtung Start - Ziel" }], [same])[0]?.oneWay).toBe(true);
  });

  it("keeps the source's length and walking times, in minutes", () => {
    const same = { ...stage, Abwicklung: "Identischer Hin- und Rückweg", ZeitZiStE: 5.25 };
    expect(map([route], [same])[0]?.stated).toEqual({ walkingMin: 275, walkingBackMin: 315, distanceKm: 12 });
    // Another way back: its row repeats what is stated for the way out.
    const [out, back] = map([route], [stage, { ...stage, Abwicklung: "Rückweg" }]);
    expect(out?.stated).toEqual({ walkingMin: 275, walkingBackMin: null, distanceKm: 12 });
    expect(back?.stated).toEqual({});
    // Mountainbikeland states no times.
    const [ride] = map([route], [{ ...same, ZeitStZiE: null, ZeitZiStE: null }]);
    expect(ride?.stated).toEqual({ walkingMin: null, walkingBackMin: null, distanceKm: 12 });
  });

  it("adds up the surfaces of the network's pieces a route runs on, without a ride", () => {
    /** One of the network's pieces, a LineString along the stage. */
    const way = (from: number, to: number, attributes: object) => ({
      BelagTLM: "paved",
      IsSTrail: 0,
      VerkehrM: "",
      geom: lineBlob([
        [2_600_000 + from * 1000, 1_200_000, 0],
        [2_600_000 + to * 1000, 1_200_000, 0],
      ]),
      ...attributes,
    });
    const geom = lineBlob(
      [0, 1, 3, 6, 10, 15].map((km): [number, number, number] => [2_600_000 + km * 1000, 1_200_000, 600]),
    );
    const ways = [
      way(0, 1, {}),
      // Drawn the other way round.
      way(3, 1, { BelagTLM: "unpaved" }),
      way(3, 6, { BelagTLM: "unpaved", IsSTrail: 1 }),
      way(6, 10, { BelagTLM: "", VerkehrM: "Gondelbahn" }),
      way(10, 15, { BelagTLM: "" }),
      // Of another route.
      way(20, 30, {}),
    ];
    const surfaceOf = (pieces: unknown[], source: AstraSource = "mountainbikeland") =>
      map([route], [{ ...stage, geom }], source, new NamedPlaces([]), pieces)[0]?.surface;
    expect(surfaceOf(ways)).toEqual({ paved: 1, unpaved: 2, singleTrail: 3, unknown: 5 });
    // Wanderland hardly marks single trails.
    expect(surfaceOf(ways, "wanderland")).toEqual({ paved: 1, unpaved: 5, singleTrail: 0, unknown: 5 });
    // Nothing known: no surface rather than one that says so.
    expect(surfaceOf([])).toBeNull();
    expect(() => surfaceOf([way(0, 1, { BelagTLM: "gravel" })])).toThrow();
  });

  it("leaves out a feeder, whose route isn't listed", () => {
    expect(map([route], [{ ...stage, NrR: "7.1" }])).toEqual([]);
  });

  it("throws on a value it doesn't know, so a changed format fails the import", () => {
    expect(() => map([route], [{ ...stage, TechnikE: "extreme" }])).toThrow();
  });
});
