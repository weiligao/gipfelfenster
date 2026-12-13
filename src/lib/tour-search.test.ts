import { describe, expect, it } from "vitest";
import { DEFAULT_BUFFER_PERCENT, parseTourSearch, tourSearchQuery } from "./tour-search";

const OPEN = { min: null, max: null };

describe("parseTourSearch", () => {
  it("defaults to ski tours with no filters", () => {
    expect(parseTourSearch({})).toEqual({
      activity: "skitouring",
      grades: [],
      ascentM: OPEN,
      hours: OPEN,
      bufferPercent: DEFAULT_BUFFER_PERCENT,
      hideUnknown: false,
      page: 1,
    });
  });

  it("reads every field", () => {
    expect(
      parseTourSearch({
        activity: "snowshoeing",
        skiGrade: "WS",
        snowshoeGrade: ["WT1", "WT3"],
        ascentMin: "500",
        ascentMax: "1200",
        hoursMin: "4",
        hoursMax: "8.5",
        buffer: "0",
        unknown: "hide",
        page: "3",
      }),
    ).toEqual({
      activity: "snowshoeing",
      grades: [
        { label: "WT1", ranks: [1] },
        { label: "WT3", ranks: [3] },
      ],
      ascentM: { min: 500, max: 1200 },
      hours: { min: 4, max: 8.5 },
      bufferPercent: 0,
      hideUnknown: true,
      page: 3,
    });
  });

  it("reads the grades of the activity's scale only", () => {
    expect(parseTourSearch({ skiGrade: ["ZS", "WT3", "WS"] }).grades.map((grade) => grade.label)).toEqual(["WS", "ZS"]);
  });

  it("leaves a range end open at the slider's end", () => {
    expect(parseTourSearch({ hoursMin: "0", hoursMax: "12" }).hours).toEqual(OPEN);
    expect(parseTourSearch({ ascentMin: "0", ascentMax: "2500" }).ascentM).toEqual(OPEN);
  });

  it("swaps a range given the wrong way round", () => {
    expect(parseTourSearch({ hoursMin: "8", hoursMax: "4" }).hours).toEqual({ min: 4, max: 8 });
  });

  it.each([
    ["activity", "hiking"],
    ["ascentMin", "-5"],
    ["ascentMax", "99999"],
    ["ascentMax", "1250"],
    ["hoursMax", "abc"],
    ["hoursMin", "4.25"],
    ["buffer", "15"],
    ["page", "0"],
    ["page", "1.5"],
    ["page", "1001"],
    ["page", "1e300"],
  ])("ignores %s=%j", (key, value) => {
    expect(parseTourSearch({ [key]: value })).toEqual(parseTourSearch({}));
  });
});

describe("tourSearchQuery", () => {
  it("round-trips a search", () => {
    const search = parseTourSearch({
      activity: "skitouring",
      skiGrade: ["WS", "ZS"],
      hoursMax: "6",
      ascentMin: "800",
      unknown: "hide",
      page: "2",
    });
    const query = tourSearchQuery(search);
    expect(query).toBe("?activity=skitouring&skiGrade=WS&skiGrade=ZS&hoursMax=6&ascentMin=800&unknown=hide&page=2");
    const params = new URLSearchParams(query);
    const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parseTourSearch(record)).toEqual(search);
  });

  it("leaves out defaults", () => {
    expect(tourSearchQuery(parseTourSearch({}))).toBe("?activity=skitouring");
  });
});
