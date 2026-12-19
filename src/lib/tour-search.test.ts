import { describe, expect, it } from "vitest";
import { dateChoices, nextDay, parseTourSearch, swissDate, tourSearchQuery } from "./tour-search";

const OPEN = { min: null, max: null };

describe("parseTourSearch", () => {
  it("defaults to ski tours with no filters", () => {
    expect(parseTourSearch({})).toEqual({
      date: null,
      from: null,
      activity: "skitouring",
      grades: [],
      routeTypes: [],
      ascentM: OPEN,
      hideUnknown: true,
      withReports: false,
      travelHours: null,
      minWeather: "good",
      minConditions: "good",
      sort: "travel",
      order: "asc",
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
        type: ["traverse", "round-trip"],
        unknown: "show",
        reports: "recent",
        travelMax: "4.5",
        weather: "any",
        conditions: "fair",
        sort: "ascent",
        order: "desc",
        date: "2027-01-16",
        from: "8509000",
        page: "3",
      }),
    ).toEqual({
      date: "2027-01-16",
      from: "8509000",
      activity: "snowshoeing",
      grades: [
        { label: "WT1", ranks: [1] },
        { label: "WT3", ranks: [3] },
      ],
      routeTypes: ["round-trip", "traverse"],
      ascentM: { min: 500, max: 1200 },
      hideUnknown: false,
      withReports: true,
      travelHours: 4.5,
      minWeather: "any",
      minConditions: "fair",
      sort: "ascent",
      order: "desc",
      page: 3,
    });
  });

  it("reads a Swiss stop number as the station, and nothing else", () => {
    expect(parseTourSearch({ from: " 8500218 " }).from).toBe("8500218");
    for (const from of ["8503000", "1234567", "850021", "85002180", "ch:1:sloid:218", "Olten"]) {
      expect(parseTourSearch({ from }).from).toBeNull();
    }
  });

  it("reads the grades of the activity's scale only", () => {
    expect(parseTourSearch({ skiGrade: ["ZS", "WT3", "WS"] }).grades.map((grade) => grade.label)).toEqual(["WS", "ZS"]);
  });

  it("reads the mountain bike groups, which cover several downhill grades", () => {
    const search = parseTourSearch({ activity: "mountain_biking", mtbGrade: ["difficult", "V3", "easy"] });
    expect(search.grades).toEqual([
      { label: "easy", ranks: [1, 2] },
      { label: "difficult", ranks: [4, 5] },
    ]);
  });

  it("leaves a range end open at the slider's end", () => {
    expect(parseTourSearch({ ascentMin: "0", ascentMax: "2500" }).ascentM).toEqual(OPEN);
  });

  it("accepts the travel limit from its low end", () => {
    expect(parseTourSearch({ travelMax: "1" }).travelHours).toBe(1);
    expect(parseTourSearch({ travelMax: "7.5" }).travelHours).toBe(7.5);
  });

  it("swaps a range given the wrong way round", () => {
    expect(parseTourSearch({ ascentMin: "1200", ascentMax: "500" }).ascentM).toEqual({ min: 500, max: 1200 });
  });

  it.each([
    ["activity", "paragliding"],
    ["ascentMin", "-5"],
    ["ascentMax", "99999"],
    ["ascentMax", "1250"],
    ["ascentMax", "abc"],
    ["type", "loop"],
    ["unknown", "hide"],
    ["reports", "all"],
    ["page", "0"],
    ["page", "1.5"],
    ["page", "1e300"],
    ["date", "2027-02-30"],
    ["date", "16.01.2027"],
    ["travelMax", "0.5"],
    ["travelMax", "8"],
    ["travelMax", "2.25"],
    ["sort", "duration"],
    ["order", "up"],
    ["weather", "poor"],
    ["conditions", "great"],
    // Filters the app no longer has: old links and remembered filters still load.
    ["hoursMax", "6"],
    ["buffer", "0"],
    ["leave", "07:30"],
    ["home", "21:00"],
  ])("ignores %s=%j", (key, value) => {
    expect(parseTourSearch({ [key]: value })).toEqual(parseTourSearch({}));
  });

  it("has no last page: the results clamp a page past the end", () => {
    expect(parseTourSearch({ page: "250" }).page).toBe(250);
  });
});

describe("tourSearchQuery", () => {
  it("round-trips a search", () => {
    const search = parseTourSearch({
      activity: "skitouring",
      skiGrade: ["WS", "ZS"],
      type: "traverse",
      ascentMin: "800",
      unknown: "show",
      reports: "recent",
      date: "2027-01-16",
      from: "8509000",
      travelMax: "5",
      sort: "name",
      order: "desc",
    });
    const query = tourSearchQuery(search, 2);
    expect(query).toBe(
      "?date=2027-01-16&from=8509000&activity=skitouring&skiGrade=WS&skiGrade=ZS&type=traverse&ascentMin=800&unknown=show" +
        "&reports=recent&travelMax=5&sort=name&order=desc&page=2",
    );
    const params = new URLSearchParams(query);
    const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parseTourSearch(record)).toEqual({ ...search, page: 2 });
  });

  it("leaves out defaults", () => {
    expect(tourSearchQuery(parseTourSearch({}))).toBe("?activity=skitouring");
  });
});

describe("dates and times", () => {
  it("finds the next day across months and years", () => {
    expect(nextDay("2026-12-14")).toBe("2026-12-15");
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2028-02-28")).toBe("2028-02-29");
  });

  it("takes today's date in Switzerland, not UTC", () => {
    expect(swissDate(new Date("2026-12-14T23:30:00Z"))).toBe("2026-12-15");
    expect(swissDate(new Date("2026-06-30T21:59:00Z"))).toBe("2026-06-30");
  });
});

describe("dateChoices", () => {
  it("offers today up to the last date with travel times", () => {
    expect(dateChoices("2026-12-14", "2026-12-17", "2026-12-15")).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
  });

  it("offers at least tomorrow, and a chosen date outside the range", () => {
    expect(dateChoices("2026-12-14", null, "2026-12-15")).toEqual(["2026-12-14", "2026-12-15"]);
    expect(dateChoices("2026-12-14", null, "2027-01-02")).toEqual(["2026-12-14", "2026-12-15", "2027-01-02"]);
  });
});
