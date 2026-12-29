import { afterEach, describe, expect, it, vi } from "vitest";
import { formatAsOf, formatDay, formatHoursMinutes, formatMeters, formatNumber } from "./format";

afterEach(() => vi.restoreAllMocks());

describe("formatMeters", () => {
  it("adds the unit", () => {
    expect(formatMeters(1250, "de-CH")).toMatch(/^1['’]250 m$/);
  });
});

describe("formatNumber", () => {
  it("groups thousands the Swiss way", () => {
    expect(formatNumber(1250, "de-CH")).toBe("1'250");
    expect(formatNumber(270, "de-CH")).toBe("270");
    expect(formatNumber(4.5, "de-CH")).toBe("4.5");
  });

  it("writes the same in a browser that groups Swiss French with a space", () => {
    const parts = [
      { type: "integer", value: "1" },
      { type: "group", value: "\u202f" },
      { type: "integer", value: "250" },
    ];
    vi.spyOn(Intl, "NumberFormat").mockImplementation(function () {
      return { format: () => "1\u202f250", formatToParts: () => parts } as unknown as Intl.NumberFormat;
    });
    expect(formatNumber(1250, "fr-CH")).toBe("1'250");
  });
});

describe("formatHoursMinutes", () => {
  it.each([
    [45, "0:45 h"],
    [245, "4:05 h"],
    [600, "10:00 h"],
  ])("shows %i minutes as %j", (minutes, text) => {
    expect(formatHoursMinutes(minutes)).toBe(text);
  });
});

describe("formatDay", () => {
  it("shows the weekday and the date, whatever the time zone", () => {
    expect(formatDay("2026-12-19", "de-CH")).toMatch(/^Sa\.?, 19\.12\.?$/);
    expect(formatDay("2026-12-19", "en-GB")).toMatch(/Sat/);
  });

  it("names the month in English, where 1/2 could be either day", () => {
    expect(formatDay("2027-01-02", "en-US")).toBe("Sat, Jan 2");
  });
});

describe("formatAsOf", () => {
  it("shows the day and the Swiss time", () => {
    expect(formatAsOf("2026-12-14T04:40:00Z", "de-CH")).toMatch(/^14\.12\.?,? 05:40$/);
  });

  it("has 24 hours in English too, like the timetable", () => {
    expect(formatAsOf("2026-12-14T16:40:00Z", "en-US")).toBe("Dec 14, 17:40");
  });
});
