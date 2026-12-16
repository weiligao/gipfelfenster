import { describe, expect, it } from "vitest";
import { regionAt } from "../../avalanche/regions";
import winter from "./fixtures/bulletin-2026-12-15.json";
import spring from "./fixtures/bulletin-2026-04-10.json";
import forecast from "./fixtures/bulletin-2026-12-17-forecast.json";
import { bulletinPdfUrl } from "./bulletin-link";
import { parseBulletin } from "./caaml";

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
    }
  });

  it("leaves out regions without a bulletin, but keeps their outlines", () => {
    expect(parsed.regions["9111"]).toBeUndefined();
    expect(parsed.regions["6131"]).toBeUndefined();
    expect(parsed.shapes.map((shape) => shape.id)).toEqual(expect.arrayContaining(["9111", "6131", "2224"]));
  });

  it("keeps only what the matching needs: no problem types or texts", () => {
    for (const region of Object.values(parsed.regions)) {
      for (const problem of region.problems) {
        expect(Object.keys(problem).sort()).toEqual(["aspects", "level", "lowerM", "upperM"]);
      }
    }
  });

  it("takes the worse of a spring day's morning and afternoon level", () => {
    const { regions } = parseBulletin(spring);
    // Morning "low", afternoon "moderate" (wet snow, without elevation or aspects).
    expect(regions["1111"]?.level).toBe(2);
    expect(regions["1111"]?.problems).toContainEqual({ level: 2, lowerM: null, upperM: null, aspects: [] });
  });

  it("finds the region a point lies in from the outlines", () => {
    expect(regionAt({ lon: 8.5934, lat: 46.6385 }, parsed.shapes)).toBe("2223"); // Andermatt
    expect(regionAt({ lon: 6.9269, lat: 46.574 }, parsed.shapes)).toBe("9111"); // Semsales
    expect(regionAt({ lon: 7.0, lat: 47.6 }, parsed.shapes)).toBeNull(); // far outside
  });
});

describe("parseBulletin, the forecast for the day after", () => {
  // Published with the evening issue: levels, and problems without a type, elevations or aspects.
  const parsed = parseBulletin(forecast);

  it("reads its levels, and its problems as holding everywhere", () => {
    expect(parsed.publishedAt).toBe("2026-12-15T16:00:00Z");
    expect(parsed.validTime).toEqual({ startTime: "2026-12-16T16:00:00Z", endTime: "2026-12-17T16:00:00Z" });
    expect(parsed.regions["2224"]).toMatchObject({ name: "Südliche Urseren", level: 3 });
    const problems = Object.values(parsed.regions).flatMap((region) => region.problems);
    expect(problems.length).toBeGreaterThan(0);
    for (const problem of problems) {
      expect(problem).toMatchObject({ lowerM: null, upperM: null, aspects: [] });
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

  it("reads a treeline bound as none, and a region without a level as no bulletin", () => {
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
      problems: [{ level: null, lowerM: null, upperM: null, aspects: [] }],
    });
    expect(parsed.regions["2222"]).toBeUndefined();
    expect(parsed.publishedAt).toBeNull();
    expect(parsed.validTime).toBeNull();
    expect(parsed.shapes.map((shape) => shape.id)).toEqual(["1111", "2222"]);
  });

  it("reads a problem type, a period or a text it doesn't know", () => {
    const parsed = parseBulletin({
      features: [
        feature({
          regions: [{ regionID: "CH-1", name: "A" }],
          dangerRatings: [{ mainValue: "moderate", validTimePeriod: "night" }],
          avalancheProblems: [{ problemType: "glide_cracks", validTimePeriod: "night", comment: "<b>Neu</b>" }],
        }),
      ],
    });
    expect(parsed.regions["1"]).toMatchObject({ level: 2, problems: [{ level: null, aspects: [] }] });
  });
});

describe("bulletinPdfUrl", () => {
  it("links SLF's PDF for the region and language", () => {
    expect(bulletinPdfUrl("2223", "de")).toBe("https://aws.slf.ch/api/bulletin/document/regional/de/2223");
  });
});
