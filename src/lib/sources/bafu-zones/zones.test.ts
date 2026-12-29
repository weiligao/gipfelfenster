import { describe, expect, it } from "vitest";
import reserves from "./fixtures/reserves-2026-12-29.json";
import restZones from "./fixtures/rest-zones-2026-12-29.json";
import { MISSING_CANTONS, USED_CANTONS } from "./cantons";
import { parseSeason, parseZones } from "./zones";

const [first] = restZones;
/** The first zone with other values; Vaud's own data may not be passed on, so none is among the fixtures. */
const withValues = (values: object) => ({ ...first, properties: { ...first?.properties, ...values } });

describe("parseZones", () => {
  const { zones, leftOut } = parseZones(restZones, "rest-zone");

  it("reads a binding zone, whose addition only repeats the rule", () => {
    expect(zones["rest-zone:32603"]).toMatchObject({
      kind: "rest-zone",
      name: "God da Plaz (Nr. 1.0)",
      rule: { de: "Zutrittsverbot (zu Fuss und Wintersportarten)" },
      isBinding: true,
      season: "20.12. - 30.04.",
      period: { from: "12-20", to: "04-30" },
      extra: null,
      url: null,
    });
    expect(zones["rest-zone:32603"]?.outline[0]?.[0]?.length).toBeGreaterThan(20);
  });

  it("reads a recommended zone with its addition", () => {
    expect(zones["rest-zone:32950"]).toMatchObject({
      isBinding: false,
      period: { from: "01-01", to: "12-31" },
      extra: expect.stringContaining("Jagdrevier: Zwingen / Forstrevier") as string,
    });
  });

  it("keeps a season in words, and Ticino's words as Italian with the canton's page", () => {
    expect(zones["rest-zone:32858"]).toMatchObject({ season: "16.12. bis Ende Skisaison.", period: null, lang: "de" });
    expect(zones["rest-zone:32136"]).toMatchObject({ lang: "it", url: expect.stringMatching(/ti\.ch/) as string });
  });

  it("skips the ways through the zones, and leaves out the cantons that don't allow the use", () => {
    expect(Object.keys(zones)).toHaveLength(4);
    expect(leftOut).toBe(0);
    for (const kanton of ["NW", "OW", "VD", "ZH"]) {
      expect(parseZones([withValues({ kanton })], "rest-zone")).toEqual({ zones: {}, leftOut: 1 });
    }
  });

  it("reads the federal reserves in every canton", () => {
    const [reserve] = reserves;
    const inVaud = { ...reserve, properties: { ...reserve?.properties, kanton: "VD" } };
    expect(parseZones([inVaud, ...reserves.slice(1)], "reserve").zones).toMatchObject({
      "reserve:1245": { name: "Combe-Grède (Nr. 2.00)", period: { from: "01-01", to: "12-31" }, lang: "fr" },
    });
  });

  it("fails on data it doesn't know", () => {
    expect(() => parseZones([], "reserve")).toThrow("No areas");
    expect(() => parseZones(restZones.slice(-1), "rest-zone")).toThrow("No areas");
    expect(() => parseZones([withValues({ schutzs_de: "neu" })], "rest-zone")).toThrow();
  });
});

describe("parseSeason", () => {
  it("reads a range however it is written", () => {
    for (const season of ["16.12. - 31.03.", "16.12 - 31.03.", "16.12.- 31.03..", "16.12. – 31.03.", "16.12.-31.03."]) {
      expect(parseSeason(season)).toEqual({ from: "12-16", to: "03-31" });
    }
  });

  it("is null for anything else", () => {
    for (const season of [
      "16.12. bis Ende Skisaison.",
      "24 dicembre - 31 marzo / 15 aprile - 15 agosto.",
      "16.12. - 15.05. resp. bis zur Öffnung der Strasse zur Alp Sardona.",
    ]) {
      expect(parseSeason(season)).toBeNull();
    }
  });
});

it("knows each canton as used or missing", () => {
  expect(new Set([...USED_CANTONS, ...MISSING_CANTONS]).size).toBe(27);
  expect(USED_CANTONS.length + MISSING_CANTONS.length).toBe(27);
});
