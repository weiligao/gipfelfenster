import { describe, expect, it } from "vitest";
import { dateChoices, nextDay, parseTourSearch, swissDate, tourPagePath, tourSearchQuery } from "./tour-search";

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
      unknownGrade: false,
      stops: ["both"],
      withoutConnection: false,
      days: [1, 0],
      withReports: false,
      checks: [],
      sources: [],
      travelHours: null,
      minWeather: "good",
      minConditions: "good",
      sort: "travel",
      order: "asc",
      view: "list",
      tour: null,
      page: 1,
    });
  });

  it("reads every field", () => {
    expect(
      parseTourSearch({
        activity: "snowshoe-tour",
        grade: ["WS", "WT1", "unknown", "WT3"],
        "ascent-min": "500",
        "ascent-max": "1200",
        type: ["traverse", "round-trip"],
        stops: ["none", "one", "walk"],
        connection: "any",
        days: ["unknown", "2", "0", "1", "2", "x"],
        reports: "recent",
        check: ["merged", "line", "x"],
        source: ["swisstopo", "hikr"],
        "travel-max": "4.5",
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
        { label: "WT1", ranks: [0.75, 1, 1.25] },
        { label: "WT3", ranks: [2.75, 3, 3.25] },
      ],
      routeTypes: ["round-trip", "traverse"],
      ascentM: { min: 500, max: 1200 },
      unknownGrade: true,
      stops: ["one", "none"],
      withoutConnection: true,
      days: [1, 2, 0],
      withReports: true,
      checks: ["line", "merged"],
      sources: ["swisstopo"],
      travelHours: 4.5,
      minWeather: "any",
      minConditions: "fair",
      sort: "ascent",
      order: "desc",
      view: "list",
      tour: null,
      page: 3,
    });
  });

  it("keeps the map in the URL, and the list, the default, out of it", () => {
    const map = parseTourSearch({ activity: "hike", view: "map" });
    expect(map.view).toBe("map");
    expect(tourSearchQuery(map)).toBe("?activity=hike&view=map");
    expect(tourSearchQuery({ ...map, view: "list" })).toBe("?activity=hike");
    expect(parseTourSearch({ view: "globe" }).view).toBe("list");
  });

  it("keeps the tour chosen on the map in the URL, not in the list's", () => {
    const map = parseTourSearch({ view: "map", tour: "7" });
    expect(map.tour).toBe(7);
    expect(tourSearchQuery(map)).toBe("?activity=ski-tour&view=map&tour=7");
    expect(tourSearchQuery({ ...map, view: "list" })).toBe("?activity=ski-tour");
    expect(parseTourSearch({ tour: "7" }).tour).toBeNull();
    expect(parseTourSearch({ view: "map", tour: "-1" }).tour).toBeNull();
  });

  it("reads a Swiss stop number as the station, and nothing else", () => {
    expect(parseTourSearch({ from: " 8500218 " }).from).toBe("8500218");
    for (const from of ["8503000", "1234567", "850021", "85002180", "ch:1:sloid:218", "Olten"]) {
      expect(parseTourSearch({ from }).from).toBeNull();
    }
  });

  it("reads the grades of the activity's scale only", () => {
    expect(parseTourSearch({ grade: ["ZS", "WT3", "WS"] }).grades.map((grade) => grade.label)).toEqual(["WS", "ZS"]);
  });

  it("reads the singletrail chips of mountain bike tours, S4 and S5 both meaning V5", () => {
    const search = parseTourSearch({ activity: "mountain-bike-tour", grade: ["S5", "V3", "S1"] });
    expect(search.grades).toEqual([
      { label: "S1", ranks: [2] },
      { label: "S5", ranks: [5] },
    ]);
  });

  it("carries L … EX between ski and high alpine tours, and ignores other scales' values", () => {
    expect(parseTourSearch({ activity: "high-alpine-tour", grade: ["ZS", "WT2"] }).grades.map((g) => g.label)).toEqual([
      "ZS",
    ]);
    expect(parseTourSearch({ activity: "hike", grade: ["WT2"] }).grades).toEqual([]);
  });

  it("leaves a range end open at the slider's end", () => {
    expect(parseTourSearch({ "ascent-min": "0", "ascent-max": "2500" }).ascentM).toEqual(OPEN);
  });

  it("accepts the travel limit from its low end", () => {
    expect(parseTourSearch({ "travel-max": "1" }).travelHours).toBe(1);
    expect(parseTourSearch({ "travel-max": "7.5" }).travelHours).toBe(7.5);
  });

  it("swaps a range given the wrong way round", () => {
    expect(parseTourSearch({ "ascent-min": "1200", "ascent-max": "500" }).ascentM).toEqual({ min: 500, max: 1200 });
  });

  it.each([
    ["activity", "paragliding"],
    ["ascent-min", "-5"],
    ["ascent-max", "99999"],
    ["ascent-max", "1250"],
    ["ascent-max", "abc"],
    ["type", "loop"],
    ["unknown", "hide"],
    ["reports", "all"],
    ["page", "0"],
    ["page", "1.5"],
    ["page", "1e300"],
    ["date", "2027-02-30"],
    ["date", "16.01.2027"],
    ["travel-max", "0.5"],
    ["travel-max", "8"],
    ["travel-max", "2.25"],
    ["sort", "duration"],
    ["order", "up"],
    ["weather", "poor"],
    ["conditions", "great"],
    // Filters the app no longer has: old links and remembered filters still load.
    ["hoursMax", "6"],
    ["snowshoeing-scale", "WT1"],
    ["activity", "rock_climbing"],
    ["skiGrade", "WS"],
    ["travelMax", "4"],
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
      activity: "ski-tour",
      grade: ["WS", "ZS", "unknown"],
      type: "traverse",
      "ascent-min": "800",
      stops: ["both", "one"],
      connection: "any",
      days: ["2", "unknown"],
      reports: "recent",
      check: "line",
      source: "camptocamp",
      date: "2027-01-16",
      from: "8509000",
      "travel-max": "5",
      sort: "name",
      order: "desc",
    });
    const query = tourSearchQuery(search, 2);
    expect(query).toBe(
      "?date=2027-01-16&from=8509000&activity=ski-tour&grade=WS&grade=ZS&grade=unknown&type=traverse&ascent-min=800&stops=both&stops=one&connection=any&days=2&days=unknown" +
        "&reports=recent&check=line&source=camptocamp&travel-max=5&sort=name&order=desc&page=2",
    );
    const params = new URLSearchParams(query);
    const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parseTourSearch(record)).toEqual({ ...search, page: 2 });
  });

  it("spells out that every stop and duration is shown, since none chosen means the default", () => {
    const search = parseTourSearch({ stops: "all", days: "all" });
    expect(search).toMatchObject({ stops: [], days: [] });
    expect(tourSearchQuery(search)).toBe("?activity=ski-tour&stops=all&days=all");
  });

  it("leaves out defaults", () => {
    expect(tourSearchQuery(parseTourSearch({}))).toBe("?activity=ski-tour");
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

it("puts only the day and the station in the address of a tour's page", () => {
  const search = parseTourSearch({ activity: "hike", weather: "any", date: "2026-12-22", from: "8509000" });
  expect(tourPagePath(7, search)).toBe("/tour/7?date=2026-12-22&from=8509000");
  expect(tourPagePath(7, parseTourSearch({ activity: "hike" }))).toBe("/tour/7");
});
