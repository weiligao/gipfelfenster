import { describe, expect, it } from "vitest";
import { lineBlob } from "./fixtures/line-blob";
import furka from "./fixtures/stage-409.json";
import { mapStages } from "./stage";

const AS_OF = "2026-12-24T03:47:00.000Z";
const route = { NrR: "7", NameR: "Test Bike", Richtung: "beide" };
/** Over a pass, 10 km from west to east. */
const stage = {
  NrR: "7",
  NrEtappe: 1,
  Abwicklung: "Hinweg",
  HoeheAufE: 900,
  HoeheAbE: 700,
  NameS: "Westdorf",
  NameZ: "Ostdorf",
  TechnikE: "medium",
  geom: lineBlob([
    [2_600_000, 1_200_000, 600],
    [2_605_000, 1_200_000, 1500],
    [2_610_000, 1_200_000, 800],
  ]),
};
const map = (routes: unknown[], stages: unknown[]) => mapStages(routes, stages, AS_OF).map(({ leg }) => leg);

describe("mapStages", () => {
  it("maps a real loop: one start, its high point, the grade and the page", () => {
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
    expect(leg?.points.map((point) => point.kind)).toEqual(["high-point"]);
    expect(leg?.points[0]?.elevationM).toBe(leg?.highestPointM);
    expect(leg?.waypointOrder?.externalIds).toEqual(["409-0-out-start", "409-0-out-high-1"]);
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

  it("swaps the names, ascent and descent of another way back", () => {
    const [out, back] = map([route], [stage, { ...stage, Abwicklung: "Rückweg" }]);
    expect(out?.title).toBe("Test Bike");
    expect(back).toMatchObject({ record: { externalId: "7-1-back" }, ascentM: 700, descentM: 900, oneWay: true });
    expect(back?.accessPoints.map((point) => point.name)).toEqual(["Ostdorf", "Westdorf"]);
  });

  it("allows both directions only where the way back is the same and the route may be ridden so", () => {
    const same = { ...stage, Abwicklung: "Identischer Hin- und Rückweg" };
    expect(map([route], [same])[0]?.oneWay).toBe(false);
    expect(map([{ ...route, Richtung: "nur in Richtung Start - Ziel" }], [same])[0]?.oneWay).toBe(true);
  });

  it("leaves out a feeder, whose route isn't listed", () => {
    expect(map([route], [{ ...stage, NrR: "7.1" }])).toEqual([]);
  });

  it("throws on a value it doesn't know, so a changed format fails the import", () => {
    expect(() => map([route], [{ ...stage, TechnikE: "extreme" }])).toThrow();
  });
});
