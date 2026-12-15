import { describe, expect, it } from "vitest";
import { regionAt } from "../../avalanche/regions";
import winter from "./fixtures/bulletin-2026-12-15.json";
import spring from "./fixtures/bulletin-2026-04-10.json";
import forecast from "./fixtures/bulletin-2026-12-17-forecast.json";
import { bulletinPdfUrl } from "./bulletin-link";
import { parseBulletin, plainText } from "./caaml";

describe("parseBulletin", () => {
  const parsed = parseBulletin(winter);

  it("reads each region's level, subdivision and problems", () => {
    expect(parsed.publishedAt).toBe("2026-12-15T07:00:00Z");
    expect(parsed.validTime).toEqual({ startTime: "2026-12-15T07:00:00Z", endTime: "2026-12-15T16:00:00Z" });
    const urseren = parsed.regions["2224"];
    expect(urseren).toMatchObject({ name: "Südliche Urseren", level: 3 });
    expect(urseren?.problems.length).toBeGreaterThan(0);
    for (const problem of urseren?.problems ?? []) {
      expect(problem.level).not.toBeNull();
      expect(problem.text).not.toBeNull();
    }
  });

  it("leaves out regions without a bulletin, but keeps their outlines", () => {
    expect(parsed.regions["9111"]).toBeUndefined();
    expect(parsed.regions["6131"]).toBeUndefined();
    expect(parsed.shapes.map((shape) => shape.id)).toEqual(expect.arrayContaining(["9111", "6131", "2224"]));
  });

  it("stores each text once, as plain text", () => {
    expect(new Set(parsed.texts).size).toBe(parsed.texts.length);
    for (const text of parsed.texts) {
      expect(text).not.toMatch(/<[^>]*>/);
    }
  });

  it("takes the worse of a spring day's morning and afternoon level", () => {
    const { regions } = parseBulletin(spring);
    // Morning "low", afternoon "moderate" (wet snow, without elevation or aspects).
    expect(regions["1111"]?.level).toBe(2);
    const later = regions["1111"]?.problems.find((problem) => problem.period === "later");
    expect(later).toMatchObject({ type: "wet_snow", level: 2, lowerM: null, upperM: null, aspects: [] });
  });

  it("finds the region a point lies in from the outlines", () => {
    expect(regionAt({ lon: 8.5934, lat: 46.6385 }, parsed.shapes)).toBe("2223"); // Andermatt
    expect(regionAt({ lon: 6.9269, lat: 46.574 }, parsed.shapes)).toBe("9111"); // Semsales
    expect(regionAt({ lon: 7.0, lat: 47.6 }, parsed.shapes)).toBeNull(); // far outside
  });
});

describe("parseBulletin, the forecast for the day after", () => {
  // Published with the evening issue: levels, and dry or wet avalanches with a text, nothing on where.
  const parsed = parseBulletin(forecast);

  it("reads its levels, and takes dry or wet avalanches from the region's groups for problems without a type", () => {
    expect(parsed.publishedAt).toBe("2026-12-15T16:00:00Z");
    expect(parsed.validTime).toEqual({ startTime: "2026-12-16T16:00:00Z", endTime: "2026-12-17T16:00:00Z" });
    expect(parsed.regions["2224"]).toMatchObject({ name: "Südliche Urseren", level: 3 });
    const problems = Object.values(parsed.regions).flatMap((region) => region.problems);
    expect(new Set(problems.map((problem) => problem.type))).toEqual(new Set(["dry_avalanches", "wet_avalanches"]));
    for (const problem of problems) {
      expect(problem).toMatchObject({ lowerM: null, upperM: null, aspects: [] });
      expect(problem.text).not.toBeNull();
    }
  });
});

describe("parseBulletin, rare cases", () => {
  const outline = {
    type: "Polygon",
    coordinates: [
      [
        [8, 46],
        [8.1, 46],
        [8.1, 46.1],
        [8, 46],
      ],
    ],
  };
  const feature = (properties: object) => ({ type: "Feature", geometry: outline, properties });

  it("reads a treeline bound and a missing text as none, and a region without a level as no bulletin", () => {
    const parsed = parseBulletin({
      features: [
        feature({
          regions: [{ regionID: "CH-1111", name: "A" }],
          dangerRatings: [{ mainValue: "low" }],
          avalancheProblems: [
            { problemType: "wet_snow", dangerRatingValue: "no_rating", elevation: { lowerBound: "treeline" } },
          ],
        }),
        feature({ regions: [{ regionID: "CH-2222", name: "B" }], dangerRatings: [{ mainValue: "no_snow" }] }),
      ],
    });
    expect(parsed.regions["1111"]).toEqual({
      name: "A",
      level: 1,
      subdivision: null,
      problems: [
        { type: "wet_snow", level: null, period: "all_day", lowerM: null, upperM: null, aspects: [], text: null },
      ],
    });
    expect(parsed.regions["2222"]).toBeUndefined();
    expect(parsed.publishedAt).toBeNull();
    expect(parsed.validTime).toBeNull();
    expect(parsed.shapes.map((shape) => shape.id)).toEqual(["1111", "2222"]);
  });

  it("stores a text that several regions share once", () => {
    const problem = { problemType: "new_snow", comment: "Gleicher Text." };
    const parsed = parseBulletin({
      features: ["CH-1", "CH-2"].map((regionID) =>
        feature({
          regions: [{ regionID, name: regionID }],
          dangerRatings: [{ mainValue: "moderate" }],
          avalancheProblems: [problem],
        }),
      ),
    });
    expect(parsed.texts).toEqual(["Gleicher Text."]);
    expect(parsed.regions["1"]?.problems[0]?.text).toBe(0);
    expect(parsed.regions["2"]?.problems[0]?.text).toBe(0);
  });
});

describe("bulletinPdfUrl", () => {
  it("links SLF's PDF for the region and language", () => {
    expect(bulletinPdfUrl("2223", "de")).toBe("https://aws.slf.ch/api/bulletin/document/regional/de/2223");
  });
});

describe("plainText", () => {
  it("turns line breaks into new lines and drops other markup", () => {
    expect(plainText("Erste Zeile. <br/> Zweite <b>Zeile</b>.")).toBe("Erste Zeile.\nZweite Zeile.");
  });

  it("leaves no angle bracket of nested tags", () => {
    expect(plainText("a<scr<b>ipt>alert(1)</script>b")).not.toMatch(/[<>]/);
  });
});
