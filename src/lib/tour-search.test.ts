import { describe, expect, it } from "vitest";
import {
  DEFAULT_BUFFER_PERCENT,
  DEFAULT_LEAVE_FROM,
  formatTime,
  dateChoices,
  nextDay,
  nextWeekend,
  parseTourSearch,
  swissDate,
  tourSearchQuery,
} from "./tour-search";

const OPEN = { min: null, max: null };

describe("parseTourSearch", () => {
  it("defaults to ski tours with no filters", () => {
    expect(parseTourSearch({})).toEqual({
      date: null,
      activity: "skitouring",
      grades: [],
      ascentM: OPEN,
      hours: OPEN,
      bufferPercent: DEFAULT_BUFFER_PERCENT,
      hideUnknown: false,
      travelHours: null,
      leaveFrom: DEFAULT_LEAVE_FROM,
      homeBy: null,
      sort: "travel",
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
        travelMax: "4.5",
        leave: "07:30",
        home: "24:30",
        sort: "name",
        date: "2027-01-16",
        page: "3",
      }),
    ).toEqual({
      date: "2027-01-16",
      activity: "snowshoeing",
      grades: [
        { label: "WT1", ranks: [1] },
        { label: "WT3", ranks: [3] },
      ],
      ascentM: { min: 500, max: 1200 },
      hours: { min: 4, max: 8.5 },
      bufferPercent: 0,
      hideUnknown: true,
      travelHours: 4.5,
      leaveFrom: 7 * 60 + 30,
      homeBy: 24 * 60 + 30,
      sort: "name",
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

  it("accepts the travel limit from its low end", () => {
    expect(parseTourSearch({ travelMax: "1" }).travelHours).toBe(1);
    expect(parseTourSearch({ travelMax: "7.5" }).travelHours).toBe(7.5);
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
    ["page", "21"],
    ["page", "1e300"],
    ["date", "2027-02-30"],
    ["date", "16.01.2027"],
    ["travelMax", "0.5"],
    ["travelMax", "8"],
    ["travelMax", "2.25"],
    ["leave", "03:30"],
    ["leave", "06:15"],
    ["leave", "6:30"],
    ["home", "11:30"],
    ["home", "25:00"],
    ["sort", "grade"],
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
      date: "2027-01-16",
      travelMax: "5",
      leave: "05:00",
      home: "21:00",
      sort: "name",
      page: "2",
    });
    const query = tourSearchQuery(search);
    expect(query).toBe(
      "?date=2027-01-16&activity=skitouring&skiGrade=WS&skiGrade=ZS&hoursMax=6&ascentMin=800&unknown=hide" +
        "&travelMax=5&leave=05%3A00&home=21%3A00&sort=name&page=2",
    );
    const params = new URLSearchParams(query);
    const record = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parseTourSearch(record)).toEqual(search);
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

  it("writes times past midnight as they are", () => {
    expect(formatTime(6 * 60)).toBe("06:00");
    expect(formatTime(24 * 60 + 30)).toBe("24:30");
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

describe("nextWeekend", () => {
  it.each([
    ["2026-12-14", ["2026-12-19", "2026-12-20"]],
    ["2026-12-19", ["2026-12-20", "2026-12-26"]],
    ["2026-12-20", ["2026-12-26", "2026-12-27"]],
  ])("after %s is %j", (today, weekend) => {
    expect(nextWeekend(today)).toEqual(weekend);
  });
});
