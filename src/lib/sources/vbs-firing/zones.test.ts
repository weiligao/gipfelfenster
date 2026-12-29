import { describe, expect, it } from "vitest";
import fixture from "./fixtures/zones-2026-12-28.json";
import { parseFiringZones } from "./zones";

const [sand] = fixture;
const withLists = (properties: object) => [{ ...sand, properties: { ...sand?.properties, ...properties } }];

describe("parseFiringZones", () => {
  const { zones, until } = parseFiringZones(fixture);

  it("reads each zone with its range, pages and outline", () => {
    expect(zones["1312.030.02"]).toMatchObject({
      range: "Sand",
      zone: "Boxen Unten",
      page: {
        de: "https://www.armee.ch/schiessanzeigen/1312.030",
        fr: "https://www.armee.ch/avisdetir/1312.030",
        it: "https://www.armee.ch/avvisoditiro/1312.030",
      },
    });
    expect(zones["1312.030.02"]?.outline[0]?.[0]).toHaveLength(5);
  });

  it("has the days with firing and their times, and joins times that overlap", () => {
    expect(zones["4110.020.02"]?.days).toMatchObject({
      "2027-01-05": {
        times: [
          { from: "07:00", to: "12:00" },
          { from: "13:00", to: "18:00" },
        ],
      },
      "2027-01-06": {
        times: [
          { from: "08:00", to: "12:00" },
          { from: "13:00", to: "18:00" },
        ],
      },
    });
  });

  it("has no days for a zone without a notice or without firing, whose days still tell how far the notices go", () => {
    expect(zones["1117.010.04"]?.days).toEqual({});
    expect(zones["1204.100.08"]?.days).toEqual({});
    expect(until).toBe("2027-01-06");
  });

  it("takes a day with firing whose notice has no PDF", () => {
    const { zones: without } = parseFiringZones(
      withLists({ pdf_de: ["", "", ""], pdf_en: ["", "", ""], pdf_fr: ["", "", ""], pdf_it: ["", "", ""] }),
    );
    expect(without["1312.030.02"]?.days["2027-01-04"]).toEqual({
      times: [{ from: "07:00", to: "21:00" }],
      notice: null,
    });
  });

  it("links another language where a PDF or page is missing, German first", () => {
    const pdf = (name: string) => `https://example.org/${name}.pdf`;
    const linksOf = (properties: object) => {
      const zone = parseFiringZones(withLists(properties)).zones["1312.030.02"];
      return { notice: zone?.days["2027-01-04"]?.notice, page: zone?.page };
    };
    const lists = { pdf_de: Array(3).fill(pdf("de")), pdf_en: Array(3).fill(pdf("en")) };
    expect(linksOf({ ...lists, pdf_fr: ["", "", ""], pdf_it: null }).notice).toEqual({
      de: pdf("de"),
      en: pdf("en"),
      fr: pdf("de"),
      it: pdf("de"),
    });
    expect(linksOf({ ...lists, pdf_de: ["", "", ""], pdf_fr: null, pdf_it: null }).notice?.de).toBe(pdf("en"));
    expect(linksOf({ url_de: null, url_it: null }).page).toEqual({
      de: "https://www.armee.ch/shootingrangebulletin/1312.030",
      en: "https://www.armee.ch/shootingrangebulletin/1312.030",
      fr: "https://www.armee.ch/avisdetir/1312.030",
      it: "https://www.armee.ch/shootingrangebulletin/1312.030",
    });
  });

  it("leaves out an outline without a range, unless it has firing", () => {
    const nameless = {
      bezeichnung: null,
      bezeichnung_ort: null,
      url_de: null,
      url_en: null,
      url_fr: null,
      url_it: null,
    };
    const noDays = {
      belegungsdatum: null,
      zeit_von: null,
      zeit_bis: null,
      pdf_de: null,
      pdf_en: null,
      pdf_fr: null,
      pdf_it: null,
    };
    const outline = withLists({ ...nameless, ...noDays, kein_schiessen: null });
    expect(Object.keys(parseFiringZones([...fixture.slice(1), ...outline]).zones)).toHaveLength(3);
    expect(() => parseFiringZones(withLists(nameless))).toThrow("without the range's name");
  });

  it("keeps no contact", () => {
    expect(JSON.stringify(zones)).not.toMatch(/@|\+41/);
  });

  it("fails on data it doesn't know", () => {
    expect(() => parseFiringZones([])).toThrow("No days");
    expect(() => parseFiringZones(withLists({ zeit_von: ["0700"] }))).toThrow("differ in length");
    expect(() => parseFiringZones(withLists({ zeit_von: ["", "", ""] }))).toThrow("without its times");
  });
});
